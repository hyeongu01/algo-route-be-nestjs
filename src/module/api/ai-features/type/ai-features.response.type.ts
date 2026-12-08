import { ApiProperty } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';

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
  @ApiProperty({ description: '문제 제목', example: '두 수의 합' })
  title: string;

  @ApiProperty({
    description: '추천 이유',
    example: '최근 해시 문제가 약해서 추천',
  })
  reason: string;
}

/** 문제 추천 결과 */
export class RecommendationResponse {
  @ApiProperty({ type: [RecommendedProblemResponse] })
  recommendations: RecommendedProblemResponse[];
}

/** 풀이 분석 결과 */
export class AnalysisResponse {
  @ApiProperty({
    description: '한 줄 요약',
    example: '정확하고 읽기 쉬운 풀이',
  })
  summary: string;

  @ApiProperty({ description: '시간복잡도', example: 'O(n log n)' })
  timeComplexity: string;

  @ApiProperty({ type: [String], description: '개선 제안' })
  suggestions: string[];
}
