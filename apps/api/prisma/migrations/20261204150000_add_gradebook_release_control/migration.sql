ALTER TABLE "GradebookItem"
ADD COLUMN "releasedToStudents" BOOLEAN NOT NULL DEFAULT true;

UPDATE "GradebookItem"
SET "releasedToStudents" = false
WHERE "assessmentId" IS NOT NULL;
