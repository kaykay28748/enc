-- Keep an enrollment's optional section within the same course.
ALTER TABLE "Section"
ADD CONSTRAINT "Section_courseId_id_key" UNIQUE ("courseId", "id");

ALTER TABLE "Enrollment"
DROP CONSTRAINT "Enrollment_sectionId_fkey";

ALTER TABLE "Enrollment"
ADD CONSTRAINT "Enrollment_courseId_sectionId_fkey"
FOREIGN KEY ("courseId", "sectionId")
REFERENCES "Section"("courseId", "id")
ON DELETE RESTRICT
ON UPDATE CASCADE;
