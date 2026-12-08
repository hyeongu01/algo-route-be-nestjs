-- 풀이 기록의 AI 분석 결과. 기록당 하나 (PK = attempt_id), 기록이 지워지면 함께 지워진다.

-- CreateTable
CREATE TABLE "attempt_analysis" (
    "attempt_id" CHAR(26) NOT NULL,
    "summary" TEXT NOT NULL,
    "time_complexity" TEXT NOT NULL,
    "suggestions" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attempt_analysis_pkey" PRIMARY KEY ("attempt_id")
);

-- AddForeignKey
ALTER TABLE "attempt_analysis" ADD CONSTRAINT "attempt_analysis_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
