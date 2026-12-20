ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "offeringYear" INTEGER;
ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "offeringNumber" INTEGER;
ALTER TABLE "Section" ADD COLUMN IF NOT EXISTS "capacity" INTEGER;

WITH ranked AS (
    SELECT
        c."id" AS id,
        EXTRACT(YEAR FROM t."startsAt")::INTEGER AS offering_year,
        ROW_NUMBER() OVER (
            PARTITION BY c."promotionalCourseId", EXTRACT(YEAR FROM t."startsAt")::INTEGER
            ORDER BY t."startsAt" ASC, c."createdAt" ASC, c."code" ASC
        )::INTEGER AS offering_number
    FROM "Course" c
    JOIN "Term" t ON t."id" = c."termId"
    WHERE c."promotionalCourseId" IS NOT NULL
)
UPDATE "Course" c
SET
    "offeringYear" = ranked.offering_year,
    "offeringNumber" = ranked.offering_number,
    "code" = p."code" || ' ' || ranked.offering_number || '/' || LPAD((ranked.offering_year % 100)::TEXT, 2, '0')
FROM ranked
JOIN "PromotionalCourse" p ON p."id" = c."promotionalCourseId"
WHERE ranked.id = c."id";

CREATE UNIQUE INDEX IF NOT EXISTS "Course_promotionalCourseId_offeringYear_offeringNumber_key"
    ON "Course"("promotionalCourseId", "offeringYear", "offeringNumber");

DROP TABLE IF EXISTS "IntakeEnrollment", "IntakeSubjectInstructor", "IntakeSubject", "CourseIntake" CASCADE;

DROP INDEX IF EXISTS "Course_intakeId_idx";
DROP INDEX IF EXISTS "Module_intakeSubjectId_idx";
DROP INDEX IF EXISTS "CourseResultSubmission_intakeId_idx";

ALTER TABLE "Course" DROP COLUMN IF EXISTS "intakeId";
ALTER TABLE "Module" DROP COLUMN IF EXISTS "intakeSubjectId";
ALTER TABLE "CourseResultSubmission" DROP COLUMN IF EXISTS "intakeId";
