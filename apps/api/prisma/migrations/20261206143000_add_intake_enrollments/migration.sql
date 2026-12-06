CREATE TYPE "IntakeEnrollmentStatus" AS ENUM ('ENROLLED', 'DEFERRED', 'WITHDRAWN', 'COMPLETED');

ALTER TABLE "Intake" ADD COLUMN "coordinatorId" UUID;

CREATE TABLE "IntakeEnrollment" (
    "id" UUID NOT NULL,
    "intakeId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" "IntakeEnrollmentStatus" NOT NULL DEFAULT 'ENROLLED',
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "statusReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "IntakeEnrollment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IntakeEnrollment_intakeId_userId_key"
    ON "IntakeEnrollment"("intakeId", "userId");
CREATE INDEX "IntakeEnrollment_userId_status_idx"
    ON "IntakeEnrollment"("userId", "status");
CREATE INDEX "IntakeEnrollment_intakeId_status_idx"
    ON "IntakeEnrollment"("intakeId", "status");

ALTER TABLE "Intake"
    ADD CONSTRAINT "Intake_coordinatorId_fkey"
    FOREIGN KEY ("coordinatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IntakeEnrollment"
    ADD CONSTRAINT "IntakeEnrollment_intakeId_fkey"
    FOREIGN KEY ("intakeId") REFERENCES "Intake"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntakeEnrollment"
    ADD CONSTRAINT "IntakeEnrollment_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
