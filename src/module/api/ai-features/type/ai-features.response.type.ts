import { ApiProperty } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import { ProblemSummaryResponse } from '@/module/api/problems/type/problem.response.type.js';

/** 기능 하나의 오늘 사용량 */
export class AiQuotaItemResponse {
  @ApiProperty({ description: '하루 허용 횟수 (UTC 기준)', example: 5 })
  limit: number;

  @ApiProperty({ description: '오늘 남은 횟수', example: 3 })
  remaining: number;

  @ApiProperty({
    type: DateResponse,
    description: '한도가 초기화되는 시각 (다음 UTC 자정)',
  })
  resetAt: DateResponse;

  static from(status: {
    limit: number;
    remaining: number;
    resetAt: number;
  }): AiQuotaItemResponse {
    return {
      limit: status.limit,
      remaining: status.remaining,
      resetAt: DateResponse.from(new Date(status.resetAt)),
    };
  }
}

/** 내 AI 사용량 */
export class AiQuotaResponse {
  @ApiProperty({ type: AiQuotaItemResponse, description: '문제 추천' })
  recommend: AiQuotaItemResponse;

  @ApiProperty({ type: AiQuotaItemResponse, description: '풀이 분석' })
  analysis: AiQuotaItemResponse;
}

/** 추천된 문제 한 건 */
export class RecommendedProblemResponse {
  @ApiProperty({
    type: ProblemSummaryResponse,
    description:
      '추천 문제. 카탈로그에 있는 문제만 나간다. 상세 경로는 /problems/{platform}/{externalId}',
  })
  problem: ProblemSummaryResponse;

  @ApiProperty({
    description: '추천 이유',
    example: '최근 해시 문제가 약해서 추천',
  })
  reason: string;
}

/** 문제 추천 결과 */
export class RecommendationResponse {
  @ApiProperty({
    type: [RecommendedProblemResponse],
    description:
      '추천 순서대로. 추천할 문제가 없으면 빈 배열 (이때는 한도를 쓰지 않는다)',
  })
  recommendations: RecommendedProblemResponse[];
}

export { AnalysisResponse } from './analysis.response.type.js';
