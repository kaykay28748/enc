-- AlterTable
ALTER TABLE "GradebookItem" ADD COLUMN "assignmentId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "GradebookItem_assignmentId_key" ON "GradebookItem"("assignmentId");

-- AddForeignKey
ALTER TABLE "GradebookItem" ADD CONSTRAINT "GradebookItem_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;