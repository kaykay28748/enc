ALTER TABLE "QuestionPool"
    ADD COLUMN "parentPoolId" UUID,
    ADD COLUMN "description" TEXT;

ALTER TABLE "QuestionBankQuestion"
    ADD COLUMN "explanation" TEXT,
    ADD COLUMN "isArchived" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Assessment"
    ADD COLUMN "shuffleQuestions" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "shuffleOptions" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "showFeedback" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "showCorrectAnswers" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "AssessmentQuestion"
    ADD COLUMN "sourceBankQuestionId" UUID;

ALTER TABLE "AssessmentAttempt"
    ADD COLUMN "selectedQuestionIds" JSONB;

DROP INDEX "QuestionPool_courseId_name_key";
CREATE UNIQUE INDEX "QuestionPool_courseId_parentPoolId_name_key" ON "QuestionPool"("courseId", "parentPoolId", "name");
CREATE UNIQUE INDEX "QuestionPool_courseId_root_name_key" ON "QuestionPool"("courseId", "name") WHERE "parentPoolId" IS NULL;

CREATE TABLE "AssessmentQuestionDraw" (
    "id" UUID NOT NULL,
    "assessmentId" UUID NOT NULL,
    "poolId" UUID NOT NULL,
    "drawCount" INTEGER NOT NULL,
    "pointsPerQuestion" INTEGER NOT NULL DEFAULT 1,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssessmentQuestionDraw_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AssessmentQuestionDraw_assessmentId_position_idx" ON "AssessmentQuestionDraw"("assessmentId", "position");
CREATE INDEX "AssessmentQuestionDraw_poolId_idx" ON "AssessmentQuestionDraw"("poolId");
CREATE INDEX "QuestionBankQuestion_poolId_isArchived_idx" ON "QuestionBankQuestion"("poolId", "isArchived");
CREATE INDEX "QuestionPool_parentPoolId_idx" ON "QuestionPool"("parentPoolId");
CREATE INDEX "AssessmentQuestion_assessmentId_idx" ON "AssessmentQuestion"("assessmentId");

ALTER TABLE "QuestionPool" ADD CONSTRAINT "QuestionPool_parentPoolId_fkey"
    FOREIGN KEY ("parentPoolId") REFERENCES "QuestionPool"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssessmentQuestionDraw" ADD CONSTRAINT "AssessmentQuestionDraw_assessmentId_fkey"
    FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssessmentQuestionDraw" ADD CONSTRAINT "AssessmentQuestionDraw_poolId_fkey"
    FOREIGN KEY ("poolId") REFERENCES "QuestionPool"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
