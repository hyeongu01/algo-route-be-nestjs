-- 사용자의 태그별 숙련도 상태. 통과 기록을 남길 때 이어서 갱신한다.
-- 기존 사용자는 처음 조회하거나 기록할 때 전체 통과 기록으로 만든다 (TagLevelsService).

-- CreateTable
CREATE TABLE "user_tag_level" (
    "user_id" CHAR(26) NOT NULL,
    "tag_id" CHAR(26) NOT NULL,
    "sum" DOUBLE PRECISION NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,
    "solved_count" INTEGER NOT NULL,
    "day" DATE NOT NULL,
    "last_solved_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_tag_level_pkey" PRIMARY KEY ("user_id","tag_id")
);

-- CreateIndex
CREATE INDEX "user_tag_level_tag_id_idx" ON "user_tag_level"("tag_id");

-- AddForeignKey
ALTER TABLE "user_tag_level" ADD CONSTRAINT "user_tag_level_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_tag_level" ADD CONSTRAINT "user_tag_level_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 수동: Prisma 스키마로 표현할 수 없는 제약
ALTER TABLE "user_tag_level" ADD CONSTRAINT "user_tag_level_solved_count_check" CHECK ("solved_count" >= 0);
