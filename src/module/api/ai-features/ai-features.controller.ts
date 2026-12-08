import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { AiFeaturesService } from './ai-features.service.js';
import { AnalyzeSolutionBody } from './dto/ai-features.body.js';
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
   * 하루 한도(recommend)에서 1회 차감한다. 처리에 실패하면 차감을 되돌린다.
   * 현재는 LLM 을 호출하지 않는 더미 응답이다.
   */
  @Post('recommendations')
  @HttpCode(200)
  @ApiSuccessResponse(RecommendationResponse)
  @ApiTooManyRequestsResponse({
    description: QUOTA_EXCEEDED,
    type: ErrorResponse,
  })
  recommend(@CurrentUser() user: User): Promise<RecommendationResponse> {
    return this.aiFeatures.recommend(user);
  }

  /**
   * 풀이 분석
   *
   * @remarks
   * 하루 한도(analysis)에서 1회 차감한다. 처리에 실패하면 차감을 되돌린다.
   * 현재는 LLM 을 호출하지 않는 더미 응답이다.
   */
  @Post('analyses')
  @HttpCode(200)
  @ApiSuccessResponse(AnalysisResponse)
  @ApiBadRequestResponse({
    description: '형식이 틀림 (error.details 에 항목별 메시지)',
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
