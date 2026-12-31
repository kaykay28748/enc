import { Readable } from "node:stream";
import type { AuthUser } from "@enc/contracts";
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { CourseAccessService } from "../courses/course-access.service.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import { AttachmentsService, sanitizeFileName } from "./attachments.service.js";
import type { StorageService } from "./storage.service.js";

const studentId = "11111111-1111-4111-8111-111111111111";
const courseId = "22222222-2222-4222-8222-222222222222";
const assignmentId = "33333333-3333-4333-8333-333333333333";
const attachmentId = "44444444-4444-4444-8444-444444444444";

const actor: AuthUser = {
  id: studentId,
  email: "student@example.edu",
  displayName: "Student",
  systemRole: "STUDENT",
  roles: ["STUDENT"],
  permissions: [],
  isActive: true,
  status: "ACTIVE",
  lastLoginAt: null,
};

function makeService(overrides: { dueAt?: Date | null } = {}) {
  const createdRow = {
    id: attachmentId,
    courseId,
    assignmentId,
    submissionId: null,
    uploadedById: studentId,
    fileName: "notes.pdf",
    contentType: "application/pdf",
    sizeBytes: 4,
    objectKey: `courses/${courseId}/assignments/${assignmentId}/key-notes.pdf`,
    createdAt: new Date("2026-12-31T10:00:00.000Z"),
    uploadedBy: { id: studentId, displayName: "Student" },
  };
  const prisma = {
    assignment: {
      findFirst: vi.fn().mockResolvedValue({ id: assignmentId, dueAt: overrides.dueAt ?? null }),
    },
    submission: {
      upsert: vi.fn().mockResolvedValue({ id: "55555555-5555-4555-8555-555555555555" }),
    },
    fileAttachment: {
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockResolvedValue(createdRow),
      findFirst: vi.fn(),
      delete: vi.fn().mockResolvedValue(createdRow),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    auditEvent: {
      create: vi.fn().mockResolvedValue({}),
    },
  };
  const courseAccess = {
    assertCanAccess: vi.fn().mockResolvedValue({ id: courseId }),
    assertCanManage: vi.fn().mockResolvedValue({ id: courseId }),
    assertCanSubmit: vi.fn().mockResolvedValue(undefined),
  };
  const storage = {
    putObject: vi.fn().mockResolvedValue(undefined),
    deleteObject: vi.fn().mockResolvedValue(undefined),
    getObjectStream: vi.fn().mockResolvedValue({
      stream: Readable.from(Buffer.from("test")),
      contentLength: 4,
    }),
  };
  const config = { get: vi.fn().mockReturnValue(25 * 1024 * 1024) };
  const service = new AttachmentsService(
    prisma as unknown as PrismaService,
    courseAccess as unknown as CourseAccessService,
    storage as unknown as StorageService,
    config as never,
  );
  return { service, prisma, courseAccess, storage };
}

const sampleFile = {
  fileName: "../../etc/notes.pdf",
  contentType: "application/pdf",
  buffer: Buffer.from("test"),
};

describe("AttachmentsService", () => {
  it("sanitizes uploaded file names to a safe basename", () => {
    expect(sanitizeFileName("../../etc/notes.pdf")).toBe("notes.pdf");
    expect(sanitizeFileName("folder\\sub\\report.docx")).toBe("report.docx");
  });

  it("uploads instructor attachments scoped to the assignment after asserting manage access", async () => {
    const { service, prisma, courseAccess, storage } = makeService();

    const result = await service.addAssignmentAttachments(
      { ...actor, systemRole: "INSTRUCTOR", roles: ["INSTRUCTOR"] as AuthUser["roles"] },
      courseId,
      assignmentId,
      [sampleFile],
    );

    expect(courseAccess.assertCanManage).toHaveBeenCalledWith(
      expect.objectContaining({ id: studentId }),
      courseId,
    );
    expect(storage.putObject).toHaveBeenCalledWith(
      expect.stringMatching(
        new RegExp(`^courses/${courseId}/assignments/${assignmentId}/.+notes\\.pdf$`),
      ),
      sampleFile.buffer,
      "application/pdf",
    );
    expect(prisma.fileAttachment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          assignmentId,
          courseId,
          submissionId: null,
          fileName: "notes.pdf",
        }),
      }),
    );
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.fileName).toBe("notes.pdf");
  });

  it("rejects assignment file upload when the user cannot manage the course", async () => {
    const { service, courseAccess, storage } = makeService();
    courseAccess.assertCanManage.mockRejectedValue(new ForbiddenException());

    await expect(
      service.addAssignmentAttachments(actor, courseId, assignmentId, [sampleFile]),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it("attaches student files to their submission without clearing existing text", async () => {
    const { service, prisma } = makeService();

    await service.addMySubmissionAttachments(actor, courseId, assignmentId, [
      { ...sampleFile, fileName: "answer.pdf" },
    ]);

    expect(prisma.submission.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: {} }));
    expect(prisma.fileAttachment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          submissionId: "55555555-5555-4555-8555-555555555555",
          assignmentId: null,
          fileName: "answer.pdf",
        }),
      }),
    );
  });

  it("blocks new submission file uploads after the assignment due date", async () => {
    const { service, storage } = makeService({ dueAt: new Date(Date.now() - 60_000) });

    await expect(
      service.addMySubmissionAttachments(actor, courseId, assignmentId, [sampleFile]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it("rejects empty files", async () => {
    const { service, storage } = makeService();
    await expect(
      service.addAssignmentAttachments(actor, courseId, assignmentId, [
        { ...sampleFile, buffer: Buffer.alloc(0) },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it("allows students to download assignment attachments and their own submission files", async () => {
    const { service, prisma, courseAccess } = makeService();
    prisma.fileAttachment.findFirst.mockResolvedValueOnce({
      id: attachmentId,
      courseId,
      assignmentId,
      submissionId: null,
      fileName: "notes.pdf",
      contentType: "application/pdf",
      sizeBytes: 4,
      objectKey: "key-notes",
      assignment: { id: assignmentId, courseId },
      submission: null,
    });
    const download = await service.getAttachmentDownload(actor, courseId, attachmentId);
    expect(download.fileName).toBe("notes.pdf");
    expect(courseAccess.assertCanAccess).toHaveBeenCalledWith(actor, courseId);

    prisma.fileAttachment.findFirst.mockResolvedValueOnce({
      id: attachmentId,
      courseId,
      assignmentId: null,
      submissionId: "sub-1",
      fileName: "mine.pdf",
      contentType: "application/pdf",
      sizeBytes: 4,
      objectKey: "key-mine",
      assignment: null,
      submission: { id: "sub-1", studentId, assignment: { courseId } },
    });
    await service.getAttachmentDownload(actor, courseId, attachmentId);
    expect(courseAccess.assertCanManage).not.toHaveBeenCalled();
  });

  it("requires course manage permission for downloading another student's submission file", async () => {
    const { service, prisma, courseAccess } = makeService();
    prisma.fileAttachment.findFirst.mockResolvedValue({
      id: attachmentId,
      courseId,
      assignmentId: null,
      submissionId: "sub-1",
      assignment: null,
      submission: {
        id: "sub-1",
        studentId: "99999999-9999-4999-8999-999999999999",
        assignment: { courseId },
      },
    });
    courseAccess.assertCanManage.mockRejectedValue(new ForbiddenException());

    await expect(
      service.getAttachmentDownload(actor, courseId, attachmentId),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("rejects downloads for attachments from a different course route", async () => {
    const { service, prisma } = makeService();
    prisma.fileAttachment.findFirst.mockResolvedValue({
      id: attachmentId,
      courseId,
      assignmentId,
      submissionId: null,
      assignment: { id: assignmentId, courseId },
      submission: null,
    });

    await expect(
      service.getAttachmentDownload(actor, "66666666-6666-4666-8666-666666666666", attachmentId),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
