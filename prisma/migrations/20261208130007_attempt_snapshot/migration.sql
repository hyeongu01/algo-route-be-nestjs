-- 풀이 기록에 기록할 때의 문제 온도·태그를 스냅샷으로 남긴다 (숙련도 계산용).
-- 이후 CMS 가 문제 온도·태그를 바꿔도 기록의 값은 그대로다.
-- 기존 기록은 기록 당시 값을 알 수 없어 지금 문제의 온도·태그로 채운다.

-- AlterTable
ALTER TABLE "attempt" ADD COLUMN     "tag_ids" CHAR(26)[],
ADD COLUMN     "temperature" SMALLINT;

-- 수동: 기존 기록 채우기
UPDATE "attempt" a
SET "temperature" = p."temperature",
    "tag_ids" = ARRAY(
      SELECT pt."tag_id" FROM "problem_tag" pt
      WHERE pt."problem_id" = a."problem_id"
      ORDER BY pt."tag_id"
    )
FROM "problem" p
WHERE p."id" = a."problem_id";

ALTER TABLE "attempt" ALTER COLUMN "temperature" SET NOT NULL;

-- 수동: Prisma 스키마로 표현할 수 없는 제약
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_temperature_check" CHECK ("temperature" BETWEEN 0 AND 100);
