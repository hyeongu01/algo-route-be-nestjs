-- 문제의 플랫폼별 정보(meta)를 없앤다. 플랫폼에서는 식별자·제목·링크만 받고,
-- 요약·제한·맵기는 우리가 직접 쓴다.
ALTER TABLE "problem" DROP CONSTRAINT "problem_meta_object_check";

-- AlterTable
ALTER TABLE "problem" DROP COLUMN "meta";
