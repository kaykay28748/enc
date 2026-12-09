ALTER TYPE "ContentStatus" ADD VALUE 'PENDING_APPROVAL';

ALTER TABLE "Assessment"
    ADD COLUMN "approvalNote" TEXT,
    ADD COLUMN "approvedAt" TIMESTAMP(3),
    ADD COLUMN "approvedById" UUID;

ALTER TABLE "Grade"
    ADD COLUMN "overrideReason" TEXT,
    ADD COLUMN "overriddenAt" TIMESTAMP(3),
    ADD COLUMN "overriddenById" UUID;

CREATE INDEX "Assessment_approvedById_idx" ON "Assessment"("approvedById");
CREATE INDEX "Grade_overriddenById_idx" ON "Grade"("overriddenById");

ALTER TABLE "Assessment"
    ADD CONSTRAINT "Assessment_approvedById_fkey"
    FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Grade"
    ADD CONSTRAINT "Grade_overriddenById_fkey"
    FOREIGN KEY ("overriddenById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
