CREATE TABLE "QuestionPool" (
    "id" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionPool_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "QuestionBankQuestion" (
    "id" UUID NOT NULL,
    "poolId" UUID NOT NULL,
    "type" "QuestionType" NOT NULL,
    "prompt" TEXT NOT NULL,
    "options" JSONB,
    "correctAnswer" JSONB,
    "points" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionBankQuestion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "QuestionPool_courseId_name_key" ON "QuestionPool"("courseId", "name");
CREATE INDEX "QuestionPool_courseId_idx" ON "QuestionPool"("courseId");
CREATE INDEX "QuestionBankQuestion_poolId_createdAt_idx" ON "QuestionBankQuestion"("poolId", "createdAt");

ALTER TABLE "QuestionPool" ADD CONSTRAINT "QuestionPool_courseId_fkey"
    FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "QuestionBankQuestion" ADD CONSTRAINT "QuestionBankQuestion_poolId_fkey"
    FOREIGN KEY ("poolId") REFERENCES "QuestionPool"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
