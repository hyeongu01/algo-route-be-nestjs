-- 온보딩 결과(초기 온도)와 기기 간 동기화 사용자 설정. 사용자당 한 행이고 사용자가 지워지면 함께 지워진다.

-- CreateTable
CREATE TABLE "user_onboarding" (
    "user_id" CHAR(26) NOT NULL,
    "temperature" SMALLINT NOT NULL,
    "answers" JSONB NOT NULL,
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_onboarding_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "user_preference" (
    "user_id" CHAR(26) NOT NULL,
    "platforms" "Platform"[],
    "default_language" "Language",
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_preference_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "user_onboarding" ADD CONSTRAINT "user_onboarding_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preference" ADD CONSTRAINT "user_preference_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 수동: Prisma 스키마로 표현할 수 없는 제약
ALTER TABLE "user_onboarding" ADD CONSTRAINT "user_onboarding_temperature_check" CHECK ("temperature" BETWEEN 0 AND 100);
ALTER TABLE "user_preference" ADD CONSTRAINT "user_preference_platforms_check" CHECK (cardinality("platforms") >= 1);
