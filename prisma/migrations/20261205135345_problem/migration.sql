-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('programmers', 'leetcode');

-- CreateTable
CREATE TABLE "problem" (
    "id" CHAR(26) NOT NULL,
    "platform" "Platform" NOT NULL,
    "external_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "spice" SMALLINT NOT NULL,
    "summary" TEXT,
    "constraints" TEXT,
    "meta" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "problem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tag" (
    "id" CHAR(26) NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "tag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "problem_tag" (
    "problem_id" CHAR(26) NOT NULL,
    "tag_id" CHAR(26) NOT NULL,

    CONSTRAINT "problem_tag_pkey" PRIMARY KEY ("problem_id","tag_id")
);

-- CreateIndex
CREATE INDEX "problem_spice_idx" ON "problem"("spice");

-- CreateIndex
CREATE UNIQUE INDEX "problem_platform_external_id_key" ON "problem"("platform", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "tag_slug_key" ON "tag"("slug");

-- CreateIndex
CREATE INDEX "problem_tag_tag_id_idx" ON "problem_tag"("tag_id");

-- AddForeignKey
ALTER TABLE "problem_tag" ADD CONSTRAINT "problem_tag_problem_id_fkey" FOREIGN KEY ("problem_id") REFERENCES "problem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "problem_tag" ADD CONSTRAINT "problem_tag_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tag"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Prisma 스키마로 표현할 수 없는 제약 (prisma migrate diff 가 만들지 않으므로 직접 추가)
-- 맵기는 1~5
ALTER TABLE "problem" ADD CONSTRAINT "problem_spice_check" CHECK ("spice" BETWEEN 1 AND 5);
-- meta 는 JSON 객체여야 한다 (세부 형식은 앱의 parseProblemMeta 가 검증)
ALTER TABLE "problem" ADD CONSTRAINT "problem_meta_object_check" CHECK (jsonb_typeof("meta") = 'object');
