import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiNotFoundResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { AiFeaturesService } from './ai-features.service.js';
import { AnalyzeSolutionBody, RecommendBody } from './dto/ai-features.body.js';
import {
  AiQuotaResponse,
  AnalysisResponse,
  RecommendationResponse,
} from './type/ai-features.response.type.js';

const QUOTA_EXCEEDED =
  '오늘 한도 초과. error.code 는 AI_QUOTA_EXCEEDED, error.details 는 { feature, limit, remaining, resetAt(epoch ms) }';

@ApiTags('ai-features')
@ApiAuth()
@Controller('ai')
export class AiFeaturesController {
  constructor(private readonly aiFeatures: AiFeaturesService) {}

  /**
   * 내 AI 사용량
   *
   * @remarks
   * 기능별 하루 한도와 남은 횟수. 한도는 UTC 자정에 초기화된다. 호출해도 횟수가 줄지 않는다.
   */
  @Get('quota')
  @ApiSuccessResponse(AiQuotaResponse)
  quota(@CurrentUser() user: User): Promise<AiQuotaResponse> {
    return this.aiFeatures.quotaStatus(user);
  }

  /**
   * 문제 추천
   *
   * @remarks
   * 사용자 설정(preferences.platforms)의 플랫폼에서 아직 통과하지 않은 문제 중에서 추천한다.
   * 카탈로그에 있는 문제만 나간다. 본문은 생략해도 된다 (count 기본 3).
   * 하루 한도(recommend)에서 1회 차감한다. 처리에 실패하거나 추천할 문제가 없으면 차감하지 않는다.
   * 현재는 LLM 을 호출하지 않는 더미 응답이다 (온도 낮은 순).
   */
  @Post('recommendations')
  @HttpCode(200)
  @ApiBody({ type: RecommendBody, required: false })
  @ApiSuccessResponse(RecommendationResponse)
  @ApiBadRequestResponse({
    description: '형식이 틀림 (error.details 에 항목별 메시지)',
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse({
    description: QUOTA_EXCEEDED,
    type: ErrorResponse,
  })
  recommend(
    @Body() body: RecommendBody,
    @CurrentUser() user: User,
  ): Promise<RecommendationResponse> {
    return this.aiFeatures.recommend(user, body.count);
  }

  /**
   * 풀이 분석
   *
   * @remarks
   * 기록당 한 번 분석해 저장한다. 처음 분석할 때만 하루 한도(analysis)에서 1회 차감하고,
   * 이미 분석한 기록이면 차감 없이 저장된 결과를 준다. 처리에 실패하면 차감을 되돌린다.
   * 저장된 결과는 풀이 기록 응답의 aiAnalysis 로도 나간다.
   * 현재는 LLM 을 호출하지 않는 더미 응답이다.
   */
  @Post('analyses')
  @HttpCode(200)
  @ApiSuccessResponse(AnalysisResponse)
  @ApiBadRequestResponse({
    description: '형식이 틀림 (error.details 에 항목별 메시지)',
    type: ErrorResponse,
  })
  @ApiNotFoundResponse({
    description:
      '없는 기록이거나 내 기록이 아님. error.code 는 attempt_not_found',
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse({
    description: QUOTA_EXCEEDED,
    type: ErrorResponse,
  })
  analyze(
    @Body() body: AnalyzeSolutionBody,
    @CurrentUser() user: User,
  ): Promise<AnalysisResponse> {
    return this.aiFeatures.analyze(user, body.recordId);
  }
}
