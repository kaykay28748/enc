import type { AttachmentList, AuthUser } from "@enc/contracts";
import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  StreamableFile,
} from "@nestjs/common";
import {
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from "@nestjs/swagger";
import type { FastifyRequest } from "fastify";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { RequirePermissions } from "../common/decorators/permissions.decorator.js";
import { Roles } from "../common/decorators/roles.decorator.js";
import { AttachmentsService, type IncomingFile } from "./attachments.service.js";

@ApiTags("attachments")
@Controller("courses/:courseId")
export class FilesController {
  constructor(
    @Inject(AttachmentsService) private readonly attachmentsService: AttachmentsService,
  ) {}

  @Post("assignments/:assignmentId/attachments")
  @RequirePermissions("content:manage")
  @ApiConsumes("multipart/form-data")
  @ApiCreatedResponse({ description: "Uploads one or more files to an assignment." })
  async uploadAssignmentAttachments(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Req() request: FastifyRequest,
  ): Promise<AttachmentList> {
    const files = await readMultipartFiles(request);
    return this.attachmentsService.addAssignmentAttachments(actor, courseId, assignmentId, files);
  }

  @Delete("assignments/:assignmentId/attachments/:attachmentId")
  @RequirePermissions("content:manage")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Removes an attachment from an assignment." })
  async deleteAssignmentAttachment(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Param("attachmentId", new ParseUUIDPipe()) attachmentId: string,
  ): Promise<void> {
    await this.attachmentsService.removeAssignmentAttachment(
      actor,
      courseId,
      assignmentId,
      attachmentId,
    );
  }

  @Post("assignments/:assignmentId/submission/attachments")
  @Roles("STUDENT")
  @ApiConsumes("multipart/form-data")
  @ApiCreatedResponse({
    description: "Uploads one or more files to the current student's submission.",
  })
  async uploadSubmissionAttachments(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Req() request: FastifyRequest,
  ): Promise<AttachmentList> {
    const files = await readMultipartFiles(request);
    return this.attachmentsService.addMySubmissionAttachments(actor, courseId, assignmentId, files);
  }

  @Delete("assignments/:assignmentId/submission/attachments/:attachmentId")
  @Roles("STUDENT")
  @HttpCode(204)
  @ApiNoContentResponse({ description: "Removes a file from the current student's submission." })
  async deleteSubmissionAttachment(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Param("attachmentId", new ParseUUIDPipe()) attachmentId: string,
  ): Promise<void> {
    await this.attachmentsService.removeMySubmissionAttachment(
      actor,
      courseId,
      assignmentId,
      attachmentId,
    );
  }

  @Get("attachments/:attachmentId/download")
  @ApiOkResponse({ description: "Downloads an attachment the user is authorized to access." })
  async downloadAttachment(
    @CurrentUser() actor: AuthUser,
    @Param("courseId", new ParseUUIDPipe()) courseId: string,
    @Param("attachmentId", new ParseUUIDPipe()) attachmentId: string,
  ): Promise<StreamableFile> {
    const file = await this.attachmentsService.getAttachmentDownload(actor, courseId, attachmentId);
    const asciiName = file.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "_");
    const disposition = `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`;
    return new StreamableFile(file.stream, {
      type: file.contentType,
      disposition,
      length: file.sizeBytes,
    });
  }
}

async function readMultipartFiles(request: FastifyRequest): Promise<IncomingFile[]> {
  if (!request.isMultipart()) {
    throw new BadRequestException("Expected a multipart/form-data file upload.");
  }
  const files: IncomingFile[] = [];
  try {
    for await (const part of request.files()) {
      const buffer = await part.toBuffer();
      files.push({
        fileName: part.filename || "file",
        contentType: part.mimetype || "application/octet-stream",
        buffer,
      });
    }
  } catch (error) {
    if ((error as { statusCode?: number })?.statusCode) throw error;
    throw new BadRequestException(`File upload failed: ${(error as Error).message}`);
  }
  if (files.length === 0) {
    throw new BadRequestException("No files were included in the upload.");
  }
  return files;
}
