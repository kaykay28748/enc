import type { Attachment } from "@enc/contracts";
import type { Prisma } from "@prisma/client";

export const attachmentInclude = {
  uploadedBy: { select: { id: true, displayName: true } },
} satisfies Prisma.FileAttachmentInclude;

type AttachmentRow = Prisma.FileAttachmentGetPayload<{ include: typeof attachmentInclude }>;

export function toAttachment(row: AttachmentRow): Attachment {
  return {
    id: row.id,
    fileName: row.fileName,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    uploadedBy: row.uploadedBy
      ? { id: row.uploadedBy.id, displayName: row.uploadedBy.displayName }
      : undefined,
    createdAt: row.createdAt.toISOString(),
  };
}
