-- CreateEnum
CREATE TYPE "AttemptResult" AS ENUM ('solved', 'failed');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('java', 'python', 'cpp', 'javascript');

-- CreateTable
CREATE TABLE "attempt" (
    "id" CHAR(26) NOT NULL,
    "user_id" CHAR(26) NOT NULL,
    "problem_id" CHAR(26) NOT NULL,
    "result" "AttemptResult" NOT NULL,
    "language" "Language" NOT NULL,
    "code" TEXT NOT NULL,
    "memo" TEXT NOT NULL DEFAULT '',
    "seconds" INTEGER,
    "blocker" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attempt_user_id_problem_id_created_at_idx" ON "attempt"("user_id", "problem_id", "created_at");

-- CreateIndex
CREATE INDEX "attempt_problem_id_idx" ON "attempt"("problem_id");

-- AddForeignKey
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_problem_id_fkey" FOREIGN KEY ("problem_id") REFERENCES "problem"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- 걸린 시간은 0 이상
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_seconds_check" CHECK ("seconds" IS NULL OR "seconds" >= 0);
