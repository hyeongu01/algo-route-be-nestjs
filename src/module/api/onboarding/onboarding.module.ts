import { Module } from '@nestjs/common';
import { MySettingsController } from './my-settings.controller.js';
import { OnboardingController } from './onboarding.controller.js';
import { OnboardingService } from './onboarding.service.js';

/** 온보딩 초기 온도 (/api/v1/onboarding)와 내 설정 (/api/v1/users/me/settings 등) */
@Module({
  controllers: [OnboardingController, MySettingsController],
  providers: [OnboardingService],
})
export class OnboardingModule {}
