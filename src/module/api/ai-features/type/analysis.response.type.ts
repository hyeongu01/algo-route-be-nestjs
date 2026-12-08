import { ApiProperty } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import type { AttemptAnalysis } from '@/lib/prisma/generated/client.js';

/**
 * 풀이 분석 결과. 기록당 하나 저장된다.
 * 풀이 기록 응답(AttemptResponse.aiAnalysis)에서도 쓰므로 ai-features 응답 파일과 따로 둔다 (순환 import 방지).
 */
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

  @ApiProperty({ type: DateResponse, description: '분석한 시각' })
  createdAt: DateResponse;

  static from(row: AttemptAnalysis): AnalysisResponse {
    return {
      summary: row.summary,
      timeComplexity: row.timeComplexity,
      suggestions: row.suggestions,
      createdAt: DateResponse.from(row.createdAt),
    };
  }
}
