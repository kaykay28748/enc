ALTER TABLE "AssessmentQuestion" ADD CONSTRAINT "AssessmentQuestion_sourceBankQuestionId_fkey"
    FOREIGN KEY ("sourceBankQuestionId") REFERENCES "QuestionBankQuestion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "AssessmentQuestion_sourceBankQuestionId_idx" ON "AssessmentQuestion"("sourceBankQuestionId");
