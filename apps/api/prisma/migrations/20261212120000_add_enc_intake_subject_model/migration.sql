-- ENC LTS architecture (additive, non-destructive)
-- Adds permanent promotional course/subject definitions and intake delivery records.
-- Existing Term/Course/Module/Enrollment data is preserved; legacy columns remain.

CREATE TABLE "PromotionalCourse" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PromotionalCourse_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Subject" (
    "id" UUID NOT NULL,
    "promotionalCourseId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "code" TEXT,
    "description" TEXT,
    "position" INTEGER NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CourseIntake" (
    "id" UUID NOT NULL,
    "promotionalCourseId" UUID NOT NULL,
    "termId" UUID,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "instructorId" UUID,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CourseIntake_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntakeSubject" (
    "id" UUID NOT NULL,
    "intakeId" UUID NOT NULL,
    "subjectId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "IntakeSubject_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntakeSubjectInstructor" (
    "id" UUID NOT NULL,
    "intakeSubjectId" UUID NOT NULL,
    "instructorId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntakeSubjectInstructor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IntakeEnrollment" (
    "id" UUID NOT NULL,
    "intakeId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" "CourseRole" NOT NULL,
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "IntakeEnrollment_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Course" ADD COLUMN "promotionalCourseId" UUID;
ALTER TABLE "Course" ADD COLUMN "intakeId" UUID;
ALTER TABLE "Module" ADD COLUMN "subjectId" UUID;
ALTER TABLE "Module" ADD COLUMN "intakeSubjectId" UUID;
ALTER TABLE "CourseResultSubmission" ADD COLUMN "intakeId" UUID;

CREATE UNIQUE INDEX "PromotionalCourse_code_key" ON "PromotionalCourse"("code");
CREATE INDEX "PromotionalCourse_archivedAt_idx" ON "PromotionalCourse"("archivedAt");
CREATE INDEX "Subject_promotionalCourseId_idx" ON "Subject"("promotionalCourseId");
CREATE UNIQUE INDEX "Subject_promotionalCourseId_position_key" ON "Subject"("promotionalCourseId", "position");
CREATE INDEX "CourseIntake_promotionalCourseId_idx" ON "CourseIntake"("promotionalCourseId");
CREATE INDEX "CourseIntake_termId_idx" ON "CourseIntake"("termId");
CREATE INDEX "CourseIntake_instructorId_idx" ON "CourseIntake"("instructorId");
CREATE INDEX "CourseIntake_archivedAt_idx" ON "CourseIntake"("archivedAt");
CREATE INDEX "IntakeSubject_subjectId_idx" ON "IntakeSubject"("subjectId");
CREATE UNIQUE INDEX "IntakeSubject_intakeId_subjectId_key" ON "IntakeSubject"("intakeId", "subjectId");
CREATE UNIQUE INDEX "IntakeSubject_intakeId_position_key" ON "IntakeSubject"("intakeId", "position");
CREATE INDEX "IntakeSubjectInstructor_instructorId_idx" ON "IntakeSubjectInstructor"("instructorId");
CREATE UNIQUE INDEX "IntakeSubjectInstructor_intakeSubjectId_instructorId_key" ON "IntakeSubjectInstructor"("intakeSubjectId", "instructorId");
CREATE INDEX "IntakeEnrollment_userId_status_idx" ON "IntakeEnrollment"("userId", "status");
CREATE INDEX "IntakeEnrollment_intakeId_status_idx" ON "IntakeEnrollment"("intakeId", "status");
CREATE UNIQUE INDEX "IntakeEnrollment_intakeId_userId_key" ON "IntakeEnrollment"("intakeId", "userId");
CREATE INDEX "Course_promotionalCourseId_idx" ON "Course"("promotionalCourseId");
CREATE INDEX "Course_intakeId_idx" ON "Course"("intakeId");
CREATE INDEX "Module_subjectId_idx" ON "Module"("subjectId");
CREATE INDEX "Module_intakeSubjectId_idx" ON "Module"("intakeSubjectId");
CREATE INDEX "CourseResultSubmission_intakeId_idx" ON "CourseResultSubmission"("intakeId");

ALTER TABLE "Subject" ADD CONSTRAINT "Subject_promotionalCourseId_fkey" FOREIGN KEY ("promotionalCourseId") REFERENCES "PromotionalCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseIntake" ADD CONSTRAINT "CourseIntake_promotionalCourseId_fkey" FOREIGN KEY ("promotionalCourseId") REFERENCES "PromotionalCourse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CourseIntake" ADD CONSTRAINT "CourseIntake_termId_fkey" FOREIGN KEY ("termId") REFERENCES "Term"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CourseIntake" ADD CONSTRAINT "CourseIntake_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IntakeSubject" ADD CONSTRAINT "IntakeSubject_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "CourseIntake"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntakeSubject" ADD CONSTRAINT "IntakeSubject_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IntakeSubjectInstructor" ADD CONSTRAINT "IntakeSubjectInstructor_intakeSubjectId_fkey" FOREIGN KEY ("intakeSubjectId") REFERENCES "IntakeSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntakeSubjectInstructor" ADD CONSTRAINT "IntakeSubjectInstructor_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IntakeEnrollment" ADD CONSTRAINT "IntakeEnrollment_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "CourseIntake"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IntakeEnrollment" ADD CONSTRAINT "IntakeEnrollment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Course" ADD CONSTRAINT "Course_promotionalCourseId_fkey" FOREIGN KEY ("promotionalCourseId") REFERENCES "PromotionalCourse"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Course" ADD CONSTRAINT "Course_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "CourseIntake"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Module" ADD CONSTRAINT "Module_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Module" ADD CONSTRAINT "Module_intakeSubjectId_fkey" FOREIGN KEY ("intakeSubjectId") REFERENCES "IntakeSubject"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CourseResultSubmission" ADD CONSTRAINT "CourseResultSubmission_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "CourseIntake"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill legacy Course -> PromotionalCourse + CourseIntake (1:1, non-destructive)
INSERT INTO "PromotionalCourse" ("id", "code", "title", "description", "archivedAt", "createdAt", "updatedAt")
SELECT c."id", c."code", c."title", c."description", c."archivedAt", c."createdAt", c."updatedAt"
FROM "Course" c
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "CourseIntake" ("id", "promotionalCourseId", "termId", "name", "startsAt", "endsAt", "instructorId", "archivedAt", "createdAt", "updatedAt")
SELECT c."id", c."id", c."termId", t."name", t."startsAt", t."endsAt", c."instructorId", c."archivedAt", c."createdAt", c."updatedAt"
FROM "Course" c
JOIN "Term" t ON t."id" = c."termId"
ON CONFLICT ("id") DO NOTHING;

UPDATE "Course" SET "promotionalCourseId" = "id", "intakeId" = "id" WHERE "promotionalCourseId" IS NULL OR "intakeId" IS NULL;

-- Backfill legacy Module (course subject) -> Subject + IntakeSubject (1:1)
INSERT INTO "Subject" ("id", "promotionalCourseId", "title", "position", "archivedAt", "createdAt", "updatedAt")
SELECT m."id", m."courseId", m."title", m."position", NULL, m."createdAt", m."updatedAt"
FROM "Module" m
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "IntakeSubject" ("id", "intakeId", "subjectId", "position", "archivedAt", "createdAt", "updatedAt")
SELECT m."id", m."courseId", m."id", m."position", NULL, m."createdAt", m."updatedAt"
FROM "Module" m
ON CONFLICT ("id") DO NOTHING;

UPDATE "Module" SET "subjectId" = "id", "intakeSubjectId" = "id" WHERE "subjectId" IS NULL OR "intakeSubjectId" IS NULL;

-- Backfill instructor assignments into intake subject instructors
INSERT INTO "IntakeSubjectInstructor" ("id", "intakeSubjectId", "instructorId", "createdAt")
SELECT mi."id", mi."moduleId", mi."instructorId", mi."createdAt"
FROM "ModuleInstructor" mi
ON CONFLICT ("id") DO NOTHING;

-- Backfill course enrollments into intake enrollments
INSERT INTO "IntakeEnrollment" ("id", "intakeId", "userId", "role", "status", "createdAt", "updatedAt")
SELECT e."id", e."courseId", e."userId", e."role", e."status", e."createdAt", e."updatedAt"
FROM "Enrollment" e
ON CONFLICT ("id") DO NOTHING;

UPDATE "CourseResultSubmission" rs
SET "intakeId" = rs."courseId"
WHERE rs."intakeId" IS NULL;
