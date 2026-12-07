DROP TABLE "ExamSchedule";
DROP TABLE "IntakeEnrollment";
DROP TABLE "IntakeModuleInstructor";
DROP TABLE "Intake";

DROP TYPE "IntakeEnrollmentStatus";
DROP TYPE "IntakeStatus";

CREATE TABLE "ModuleInstructor" (
    "id" UUID NOT NULL,
    "moduleId" UUID NOT NULL,
    "instructorId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ModuleInstructor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExamSchedule" (
    "id" UUID NOT NULL,
    "courseId" UUID NOT NULL,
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

CREATE UNIQUE INDEX "ModuleInstructor_moduleId_instructorId_key"
    ON "ModuleInstructor"("moduleId", "instructorId");
CREATE INDEX "ModuleInstructor_instructorId_idx" ON "ModuleInstructor"("instructorId");
CREATE UNIQUE INDEX "ExamSchedule_courseId_assessmentId_key"
    ON "ExamSchedule"("courseId", "assessmentId");
CREATE INDEX "ExamSchedule_courseId_startAt_endAt_idx"
    ON "ExamSchedule"("courseId", "startAt", "endAt");

ALTER TABLE "ModuleInstructor"
    ADD CONSTRAINT "ModuleInstructor_moduleId_fkey"
    FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ModuleInstructor"
    ADD CONSTRAINT "ModuleInstructor_instructorId_fkey"
    FOREIGN KEY ("instructorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExamSchedule"
    ADD CONSTRAINT "ExamSchedule_courseId_fkey"
    FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExamSchedule"
    ADD CONSTRAINT "ExamSchedule_assessmentId_fkey"
    FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
