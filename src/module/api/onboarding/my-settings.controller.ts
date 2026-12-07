import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNoContentResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { OnboardingBody } from './dto/onboarding.body.js';
import { UpdatePreferencesBody } from './dto/update-preferences.body.js';
import { OnboardingService } from './onboarding.service.js';
import {
  OnboardingResponse,
  PreferencesResponse,
  UserSettingsResponse,
} from './type/user-settings.response.type.js';

const BAD_REQUEST = '형식이 틀림 (error.details 에 항목별 메시지)';

/** 내 온보딩 결과와 설정 (기기 간 동기화) */
@ApiTags('users')
@ApiAuth()
@Controller('users/me')
export class MySettingsController {
  constructor(private readonly onboarding: OnboardingService) {}

  /**
   * 내 온보딩 결과와 설정
   *
   * @remarks
   * 온보딩을 안 했으면 onboarding 이 null. 설정을 저장한 적이 없으면 기본값이 오고 preferences.updatedAt 이 null.
   */
  @Get('settings')
  @ApiSuccessResponse(UserSettingsResponse)
  settings(@CurrentUser() user: User): Promise<UserSettingsResponse> {
    return this.onboarding.settings(user.id);
  }

  /**
   * 온보딩 답변 저장
   *
   * @remarks
   * 서버가 초기 온도를 추정해 저장한다 (이미 있으면 덮어쓴다). 같은 문제는 마지막 답만 쓰고,
   * 없는 문제는 무시한다. 아는 문제가 하나도 없으면 400 (error.code: onboarding_no_known_problems).
   */
  @Put('onboarding')
  @ApiSuccessResponse(OnboardingResponse)
  @ApiBadRequestResponse({
    description: `${BAD_REQUEST} 또는 아는 문제가 없음 (error.code: onboarding_no_known_problems)`,
    type: ErrorResponse,
  })
  saveOnboarding(
    @CurrentUser() user: User,
    @Body() body: OnboardingBody,
  ): Promise<OnboardingResponse> {
    return this.onboarding.saveOnboarding(user.id, body);
  }

  /**
   * 온보딩 결과 삭제
   *
   * @remarks 없어도 204.
   */
  @Delete('onboarding')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '삭제함 (없었어도 같다)' })
  deleteOnboarding(@CurrentUser() user: User): Promise<void> {
    return this.onboarding.deleteOnboarding(user.id);
  }

  /**
   * 설정 수정
   *
   * @remarks
   * 보낸 필드만 바꾼다. defaultLanguage: null 은 "지정 안 함". 처음 저장하면 생략한 필드는 기본값.
   */
  @Patch('preferences')
  @ApiSuccessResponse(PreferencesResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  updatePreferences(
    @CurrentUser() user: User,
    @Body() body: UpdatePreferencesBody,
  ): Promise<PreferencesResponse> {
    return this.onboarding.updatePreferences(user.id, body);
  }
}
