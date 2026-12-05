-- 기존 데이터 정리: 이메일은 소문자로, 이름이 없으면 이메일 '@' 앞부분으로 채운다
UPDATE "user" SET "email" = lower("email") WHERE "email" <> lower("email");
UPDATE "user" SET "name" = split_part("email", '@', 1) WHERE "name" IS NULL;

-- AlterTable
ALTER TABLE "user" ALTER COLUMN "email" SET NOT NULL,
ALTER COLUMN "name" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");
