import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import type { Attachment, AttachmentList, AuthUser } from "@enc/contracts";
import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { CourseAccessService } from "../courses/course-access.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { attachmentInclude, toAttachment } from "./attachment.mapper.js";
import { StorageService } from "./storage.service.js";

const MAX_ATTACHMENTS_PER_ITEM = 20;

export interface IncomingFile {
  fileName: string;
  contentType: string;
  buffer: Buffer;
}

export interface AttachmentDownload {
  stream: Readable;
  contentType: string;
  sizeBytes: number;
  fileName: string;
}

export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "file";
  const cleaned = Array.from(base)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      return code < 32 || code === 127 || '<>:"|?*'.includes(ch) ? "_" : ch;
    })
    .join("")
    .trim();
  return (cleaned || "file").slice(0, 200);
}

@Injectable()
export class AttachmentsService {
  private readonly maxFileBytes: number;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CourseAccessService) private readonly courseAccess: CourseAccessService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.maxFileBytes = config.get<number>("MAX_UPLOAD_FILE_BYTES") ?? 25 * 1024 * 1024;
  }

  async addAssignmentAttachments(
    actor: AuthUser,
    courseId: string,
    assignmentId: string,
    files: IncomingFile[],
  ): Promise<AttachmentList> {
    await this.courseAccess.assertCanManage(actor, courseId);
    const assignment = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, courseId },
      select: { id: true },
    });
    if (!assignment) throw new NotFoundException("Assignment not found.");

    const existingCount = await this.prisma.fileAttachment.count({ where: { assignmentId } });
    this.assertUploadBatch(files, existingCount);

    const items = await this.storeFiles(
      files,
      (file) => ({
        courseId,
        assignmentId,
        objectKey: `courses/${courseId}/assignments/${assignmentId}/${randomUUID()}-${file.fileName}`,
      }),
      actor.id,
    );

    await this.writeAudit(actor.id, "assignment.attachments_added", "Assignment", assignmentId, {
      courseId,
      fileNames: files.map((f) => f.fileName),
    });
    return { items };
  }

  async removeAssignmentAttachment(
    actor: AuthUser,
    courseId: string,
    assignmentId: string,
    attachmentId: string,
  ): Promise<void> {
    await this.courseAccess.assertCanManage(actor, courseId);
    const row = await this.prisma.fileAttachment.findFirst({
      where: { id: attachmentId, courseId, assignmentId },
      select: { id: true, objectKey: true },
    });
    if (!row) throw new NotFoundException("Attachment not found.");

    await this.prisma.fileAttachment.delete({ where: { id: row.id } });
    await this.storage.deleteObject(row.objectKey);
  }

  async addMySubmissionAttachments(
    actor: AuthUser,
    courseId: string,
    assignmentId: string,
    files: IncomingFile[],
  ): Promise<AttachmentList> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    await this.courseAccess.assertCanSubmit(actor, courseId);
    const assignment = await this.findSubmittableAssignment(courseId, assignmentId);

    const submission = await this.prisma.submission.upsert({
      where: { assignmentId_studentId: { assignmentId, studentId: actor.id } },
      create: { assignmentId, studentId: actor.id, content: null },
      update: {},
      select: { id: true },
    });

    const existingCount = await this.prisma.fileAttachment.count({
      where: { submissionId: submission.id },
    });
    this.assertUploadBatch(files, existingCount);

    const items = await this.storeFiles(
      files,
      (file) => ({
        courseId,
        submissionId: submission.id,
        objectKey: `courses/${courseId}/submissions/${submission.id}/${randomUUID()}-${file.fileName}`,
      }),
      actor.id,
    );

    await this.writeAudit(actor.id, "submission.attachments_added", "Submission", submission.id, {
      courseId,
      assignmentId: assignment.id,
      fileNames: files.map((f) => f.fileName),
    });
    return { items };
  }

  async removeMySubmissionAttachment(
    actor: AuthUser,
    courseId: string,
    assignmentId: string,
    attachmentId: string,
  ): Promise<void> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    await this.courseAccess.assertCanSubmit(actor, courseId);
    await this.findSubmittableAssignment(courseId, assignmentId);

    const row = await this.prisma.fileAttachment.findFirst({
      where: {
        id: attachmentId,
        courseId,
        submission: { assignmentId, studentId: actor.id },
      },
      select: { id: true, objectKey: true },
    });
    if (!row) throw new NotFoundException("Attachment not found.");

    await this.prisma.fileAttachment.delete({ where: { id: row.id } });
    await this.storage.deleteObject(row.objectKey);
  }

  async getAttachmentDownload(
    actor: AuthUser,
    courseId: string,
    attachmentId: string,
  ): Promise<AttachmentDownload> {
    const row = await this.prisma.fileAttachment.findFirst({
      where: { id: attachmentId, courseId },
      include: {
        assignment: { select: { id: true, courseId: true } },
        submission: {
          select: {
            id: true,
            studentId: true,
            assignment: { select: { courseId: true } },
          },
        },
      },
    });
    if (!row) throw new NotFoundException("Attachment not found.");

    const owningCourseId = row.assignment?.courseId ?? row.submission?.assignment.courseId;
    if (!owningCourseId || owningCourseId !== courseId) {
      throw new NotFoundException("Attachment not found.");
    }

    if (row.assignmentId) {
      await this.courseAccess.assertCanAccess(actor, courseId);
    } else if (row.submissionId) {
      if (row.submission?.studentId === actor.id) {
        await this.courseAccess.assertCanAccess(actor, courseId);
      } else {
        await this.courseAccess.assertCanManage(actor, courseId);
      }
    } else {
      throw new NotFoundException("Attachment not found.");
    }

    try {
      const object = await this.storage.getObjectStream(row.objectKey);
      return {
        stream: object.stream,
        contentType: row.contentType,
        sizeBytes: object.contentLength ?? row.sizeBytes,
        fileName: row.fileName,
      };
    } catch {
      throw new NotFoundException("The stored file could not be found.");
    }
  }

  private async findSubmittableAssignment(courseId: string, assignmentId: string) {
    const assignment = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, courseId },
      select: { id: true, dueAt: true },
    });
    if (!assignment) throw new NotFoundException("Assignment not found.");
    if (assignment.dueAt && assignment.dueAt.getTime() < Date.now()) {
      throw new BadRequestException("The submission deadline for this assignment has passed.");
    }
    return assignment;
  }

  private assertUploadBatch(files: IncomingFile[], existingCount: number): void {
    if (files.length === 0) {
      throw new BadRequestException("Select at least one file to upload.");
    }
    if (existingCount + files.length > MAX_ATTACHMENTS_PER_ITEM) {
      throw new BadRequestException(
        `A maximum of ${MAX_ATTACHMENTS_PER_ITEM} files can be attached.`,
      );
    }
    for (const file of files) {
      if (file.buffer.byteLength === 0) {
        throw new BadRequestException(`File "${file.fileName}" is empty.`);
      }
      if (file.buffer.byteLength > this.maxFileBytes) {
        throw new BadRequestException(
          `File "${file.fileName}" exceeds the ${Math.floor(this.maxFileBytes / (1024 * 1024))} MB size limit.`,
        );
      }
    }
  }

  private async storeFiles(
    files: IncomingFile[],
    scope: (file: { fileName: string }) => {
      courseId: string;
      assignmentId?: string;
      submissionId?: string;
      objectKey: string;
    },
    uploadedById: string,
  ): Promise<Attachment[]> {
    const createdIds: string[] = [];
    const uploadedKeys: string[] = [];
    const results: Attachment[] = [];

    try {
      for (const incoming of files) {
        const fileName = sanitizeFileName(incoming.fileName);
        const contentType = incoming.contentType?.trim() || "application/octet-stream";
        const target = scope({ fileName });

        await this.storage.putObject(target.objectKey, incoming.buffer, contentType);
        uploadedKeys.push(target.objectKey);

        const row = await this.prisma.fileAttachment.create({
          data: {
            courseId: target.courseId,
            assignmentId: target.assignmentId ?? null,
            submissionId: target.submissionId ?? null,
            uploadedById,
            fileName,
            contentType,
            sizeBytes: incoming.buffer.byteLength,
            objectKey: target.objectKey,
          },
          include: attachmentInclude,
        });
        createdIds.push(row.id);
        results.push(toAttachment(row));
      }
      return results;
    } catch (error) {
      if (createdIds.length) {
        await this.prisma.fileAttachment
          .deleteMany({ where: { id: { in: createdIds } } })
          .catch(() => undefined);
      }
      for (const key of uploadedKeys) {
        await this.storage.deleteObject(key);
      }
      throw error;
    }
  }

  private async writeAudit(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.prisma.auditEvent.create({
        data: {
          actorId,
          action,
          entityType,
          entityId,
          metadata: metadata as Prisma.InputJsonValue,
        },
      });
    } catch {
      // Audit logging should not block file operations.
    }
  }
}
