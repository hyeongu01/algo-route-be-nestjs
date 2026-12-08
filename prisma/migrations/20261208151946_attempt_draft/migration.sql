-- 진행 중인 풀이 (사용자 × 문제당 하나). 끝내면 완료 기록(attempt)을 만들고 이 행은 지운다.
-- 완료 기록만 attempt 에 두려고 따로 둔다.

-- CreateTable
CREATE TABLE "attempt_draft" (
    "id" CHAR(26) NOT NULL,
    "user_id" CHAR(26) NOT NULL,
    "problem_id" CHAR(26) NOT NULL,
    "language" "Language",
    "code" TEXT NOT NULL DEFAULT '',
    "memo" TEXT NOT NULL DEFAULT '',
    "seconds" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attempt_draft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attempt_draft_problem_id_idx" ON "attempt_draft"("problem_id");

-- CreateIndex
CREATE UNIQUE INDEX "attempt_draft_user_id_problem_id_key" ON "attempt_draft"("user_id", "problem_id");

-- AddForeignKey
ALTER TABLE "attempt_draft" ADD CONSTRAINT "attempt_draft_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempt_draft" ADD CONSTRAINT "attempt_draft_problem_id_fkey" FOREIGN KEY ("problem_id") REFERENCES "problem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 수동: Prisma 스키마로 표현할 수 없는 제약
ALTER TABLE "attempt_draft" ADD CONSTRAINT "attempt_draft_seconds_check" CHECK ("seconds" >= 0);
