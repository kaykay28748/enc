-- Scoped admin role tables + audit actor role

CREATE TABLE IF NOT EXISTS "UserRole" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" UUID NOT NULL,
  "role" "SystemRole" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserRole_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserRole_userId_role_key" ON "UserRole"("userId", "role");
CREATE INDEX IF NOT EXISTS "UserRole_role_idx" ON "UserRole"("role");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'UserRole_userId_fkey'
  ) THEN
    ALTER TABLE "UserRole"
      ADD CONSTRAINT "UserRole_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "AuditEvent" ADD COLUMN IF NOT EXISTS "actorRole" TEXT;
CREATE INDEX IF NOT EXISTS "AuditEvent_actorId_createdAt_idx" ON "AuditEvent"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditEvent_entityType_entityId_createdAt_idx" ON "AuditEvent"("entityType", "entityId", "createdAt");

INSERT INTO "UserRole" ("id", "userId", "role")
SELECT gen_random_uuid(), u."id", u."systemRole"
FROM "User" u
WHERE NOT EXISTS (
  SELECT 1 FROM "UserRole" ur WHERE ur."userId" = u."id" AND ur."role" = u."systemRole"
);

INSERT INTO "UserRole" ("id", "userId", "role")
SELECT gen_random_uuid(), u."id", 'SYSTEM_ADMIN'::"SystemRole"
FROM "User" u
WHERE u."systemRole" = 'ADMIN'::"SystemRole"
  AND NOT EXISTS (
    SELECT 1 FROM "UserRole" ur WHERE ur."userId" = u."id" AND ur."role" = 'SYSTEM_ADMIN'::"SystemRole"
  );