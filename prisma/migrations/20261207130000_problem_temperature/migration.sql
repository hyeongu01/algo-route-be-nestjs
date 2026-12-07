-- 난이도를 맵기(1~5)에서 온도(0~100)로 바꾼다.
-- 기존 값은 각 20도 구간의 가운데로 옮긴다: 1→10, 2→30, 3→50, 4→70, 5→90.
-- 체감 투표(spice_vote)는 지우지 않고 이름만 바꾼다.

-- problem.spice → problem.temperature
ALTER TABLE "problem" DROP CONSTRAINT "problem_spice_check";
ALTER TABLE "problem" RENAME COLUMN "spice" TO "temperature";
UPDATE "problem" SET "temperature" = "temperature" * 20 - 10;
ALTER TABLE "problem" ADD CONSTRAINT "problem_temperature_check" CHECK ("temperature" BETWEEN 0 AND 100);
ALTER INDEX "problem_spice_idx" RENAME TO "problem_temperature_idx";

-- spice_vote → temperature_vote
ALTER TYPE "SpiceVoteValue" RENAME TO "TemperatureVoteValue";
ALTER TABLE "spice_vote" RENAME TO "temperature_vote";
ALTER TABLE "temperature_vote" RENAME CONSTRAINT "spice_vote_pkey" TO "temperature_vote_pkey";
ALTER TABLE "temperature_vote" RENAME CONSTRAINT "spice_vote_user_id_fkey" TO "temperature_vote_user_id_fkey";
ALTER TABLE "temperature_vote" RENAME CONSTRAINT "spice_vote_problem_id_fkey" TO "temperature_vote_problem_id_fkey";
ALTER INDEX "spice_vote_problem_id_idx" RENAME TO "temperature_vote_problem_id_idx";
