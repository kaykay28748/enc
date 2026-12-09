-- CreateEnum
CREATE TYPE "ResultSubmissionStatus" AS ENUM ('NOT_SUBMITTED', 'DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CORRECTION_REQUIRED', 'RESUBMITTED', 'APPROVED', 'LOCKED', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "CorrectionRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "CourseResultSubmission" (
    "id" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "termId" UUID NOT NULL,
    "submittedById" UUID,
    "reviewedById" UUID,
    "approvedById" UUID,
    "status" "ResultSubmissionStatus" NOT NULL DEFAULT 'NOT_SUBMITTED',
    "version" INTEGER NOT NULL DEFAULT 1,
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "lockedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "approvalNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseResultSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentResultRecord" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "totalScore" DOUBLE PRECISION,
    "finalGrade" TEXT,
    "gradePoints" DOUBLE PRECISION,
    "remark" TEXT,
    "componentSnapshot" JSONB,
    "isComplete" BOOLEAN NOT NULL DEFAULT false,
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentResultRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GradeAdjustment" (
    "id" UUID NOT NULL,
    "resultRecordId" UUID NOT NULL,
    "adjustedById" UUID NOT NULL,
    "previousScore" DOUBLE PRECISION,
    "previousGrade" TEXT,
    "newScore" DOUBLE PRECISION,
    "newGrade" TEXT,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GradeAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResultCorrectionRequest" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "requestedById" UUID NOT NULL,
    "reviewedById" UUID,
    "status" "CorrectionRequestStatus" NOT NULL DEFAULT 'PENDING',
    "currentScore" DOUBLE PRECISION,
    "currentGrade" TEXT,
    "requestedScore" DOUBLE PRECISION,
    "requestedGrade" TEXT,
    "reason" TEXT NOT NULL,
    "reviewNote" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "ResultCorrectionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourseResultSubmission_termId_status_idx" ON "CourseResultSubmission"("termId", "status");
CREATE INDEX "CourseResultSubmission_status_idx" ON "CourseResultSubmission"("status");
CREATE UNIQUE INDEX "CourseResultSubmission_courseId_termId_key" ON "CourseResultSubmission"("courseId", "termId");
CREATE INDEX "StudentResultRecord_studentId_idx" ON "StudentResultRecord"("studentId");
CREATE UNIQUE INDEX "StudentResultRecord_submissionId_studentId_key" ON "StudentResultRecord"("submissionId", "studentId");
CREATE INDEX "GradeAdjustment_resultRecordId_createdAt_idx" ON "GradeAdjustment"("resultRecordId", "createdAt");
CREATE INDEX "ResultCorrectionRequest_submissionId_status_idx" ON "ResultCorrectionRequest"("submissionId", "status");
CREATE INDEX "ResultCorrectionRequest_studentId_idx" ON "ResultCorrectionRequest"("studentId");

-- AddForeignKey
ALTER TABLE "CourseResultSubmission" ADD CONSTRAINT "CourseResultSubmission_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseResultSubmission" ADD CONSTRAINT "CourseResultSubmission_termId_fkey" FOREIGN KEY ("termId") REFERENCES "Term"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CourseResultSubmission" ADD CONSTRAINT "CourseResultSubmission_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CourseResultSubmission" ADD CONSTRAINT "CourseResultSubmission_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CourseResultSubmission" ADD CONSTRAINT "CourseResultSubmission_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StudentResultRecord" ADD CONSTRAINT "StudentResultRecord_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "CourseResultSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudentResultRecord" ADD CONSTRAINT "StudentResultRecord_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StudentResultRecord" ADD CONSTRAINT "StudentResultRecord_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GradeAdjustment" ADD CONSTRAINT "GradeAdjustment_resultRecordId_fkey" FOREIGN KEY ("resultRecordId") REFERENCES "StudentResultRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GradeAdjustment" ADD CONSTRAINT "GradeAdjustment_adjustedById_fkey" FOREIGN KEY ("adjustedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ResultCorrectionRequest" ADD CONSTRAINT "ResultCorrectionRequest_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "CourseResultSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ResultCorrectionRequest" ADD CONSTRAINT "ResultCorrectionRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ResultCorrectionRequest" ADD CONSTRAINT "ResultCorrectionRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ResultCorrectionRequest" ADD CONSTRAINT "ResultCorrectionRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
