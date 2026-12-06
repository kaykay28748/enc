CREATE TYPE "IntakeStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'COMPLETED', 'ARCHIVED');
CREATE TYPE "ExamLockStatus" AS ENUM ('DRAFT', 'APPROVED_LOCKED');

CREATE TABLE "Intake" (
    "id" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "status" "IntakeStatus" NOT NULL DEFAULT 'UPCOMING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Intake_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntakeModuleInstructor" (
    "id" UUID NOT NULL,
    "intakeId" UUID NOT NULL,
    "moduleId" UUID NOT NULL,
    "instructorId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntakeModuleInstructor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExamSchedule" (
    "id" UUID NOT NULL,
    "intakeId" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "venue" TEXT NOT NULL,
    "lockStatus" "ExamLockStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ExamSchedule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Intake_code_key" ON "Intake"("code");
CREATE INDEX "Intake_courseId_status_idx" ON "Intake"("courseId", "status");
CREATE INDEX "Intake_status_startsAt_idx" ON "Intake"("status", "startsAt");
CREATE UNIQUE INDEX "IntakeModuleInstructor_intakeId_moduleId_instructorId_key"
    ON "IntakeModuleInstructor"("intakeId", "moduleId", "instructorId");
CREATE INDEX "IntakeModuleInstructor_moduleId_intakeId_idx"
    ON "IntakeModuleInstructor"("moduleId", "intakeId");
CREATE INDEX "IntakeModuleInstructor_instructorId_intakeId_idx"
    ON "IntakeModuleInstructor"("instructorId", "intakeId");
CREATE UNIQUE INDEX "ExamSchedule_intakeId_assessmentId_key"
    ON "ExamSchedule"("intakeId", "assessmentId");
CREATE INDEX "ExamSchedule_intakeId_startAt_endAt_idx"
    ON "ExamSchedule"("intakeId", "startAt", "endAt");

ALTER TABLE "Intake"
    ADD CONSTRAINT "Intake_courseId_fkey"
    FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IntakeModuleInstructor"
    ADD CONSTRAINT "IntakeModuleInstructor_intakeId_fkey"
    FOREIGN KEY ("intakeId") REFERENCES "Intake"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntakeModuleInstructor"
    ADD CONSTRAINT "IntakeModuleInstructor_moduleId_fkey"
    FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntakeModuleInstructor"
    ADD CONSTRAINT "IntakeModuleInstructor_instructorId_fkey"
    FOREIGN KEY ("instructorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExamSchedule"
    ADD CONSTRAINT "ExamSchedule_intakeId_fkey"
    FOREIGN KEY ("intakeId") REFERENCES "Intake"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExamSchedule"
    ADD CONSTRAINT "ExamSchedule_assessmentId_fkey"
    FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
