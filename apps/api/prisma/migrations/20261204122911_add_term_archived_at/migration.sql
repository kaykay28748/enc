-- AlterTable
ALTER TABLE "Term" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Term_archivedAt_idx" ON "Term"("archivedAt");
