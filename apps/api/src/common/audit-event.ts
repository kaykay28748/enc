import type { Prisma } from "@prisma/client";

type AuditActor = { id: string; systemRole?: string; roles?: string[] } | string | null | undefined;

export async function writeAuditEvent(
  transaction: Prisma.TransactionClient,
  actor: AuditActor,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Prisma.InputJsonValue,
): Promise<void> {
  const actorId = typeof actor === "string" ? actor : (actor?.id ?? null);
  const actorRole =
    typeof actor === "object" && actor
      ? (actor.roles?.[0] ?? actor.systemRole ?? null)
      : null;

  try {
    await transaction.auditEvent.create({
      data: {
        actorId,
        actorRole,
        action,
        entityType,
        entityId,
        metadata,
      } as Prisma.AuditEventUncheckedCreateInput,
    });
  } catch {
    // Backward-compatible fallback when actorRole migration has not been applied yet.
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
}
