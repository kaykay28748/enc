import type { Prisma } from "@prisma/client";

export async function writeAuditEvent(
  transaction: Prisma.TransactionClient,
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Prisma.InputJsonValue,
): Promise<void> {
  await transaction.auditEvent.create({
    data: {
      actorId,
      action,
      entityType,
      entityId,
      metadata,
    },
  });
}
