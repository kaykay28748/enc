CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'TRANSFERRED');

ALTER TABLE "User"
  ADD COLUMN "serviceNumber" TEXT,
  ADD COLUMN "rank" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "accountStatus" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN "passwordHash" TEXT,
  ADD COLUMN "passwordSalt" TEXT,
  ADD COLUMN "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lockedUntil" TIMESTAMP(3);

UPDATE "User"
SET "accountStatus" = 'SUSPENDED'
WHERE "isActive" = false;

CREATE UNIQUE INDEX "User_serviceNumber_key" ON "User"("serviceNumber");

CREATE TABLE "SystemBackup" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "triggeredById" UUID NOT NULL,
  "fileName" TEXT NOT NULL,
  "sizeBytes" BIGINT,
  "status" TEXT NOT NULL,
  "failure" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SystemBackup_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SystemBackup_createdAt_idx" ON "SystemBackup"("createdAt");

ALTER TABLE "SystemBackup"
  ADD CONSTRAINT "SystemBackup_triggeredById_fkey"
  FOREIGN KEY ("triggeredById") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION prevent_audit_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit events are append-only.';
END;
$$;

CREATE TRIGGER "AuditEvent_immutable_rows"
BEFORE UPDATE OR DELETE ON "AuditEvent"
FOR EACH ROW EXECUTE FUNCTION prevent_audit_event_mutation();

CREATE TRIGGER "AuditEvent_immutable_truncate"
BEFORE TRUNCATE ON "AuditEvent"
FOR EACH STATEMENT EXECUTE FUNCTION prevent_audit_event_mutation();
