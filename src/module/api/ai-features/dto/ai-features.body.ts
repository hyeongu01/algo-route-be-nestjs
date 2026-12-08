import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const RECOMMEND_COUNT_DEFAULT = 3;
export const RECOMMEND_COUNT_MAX = 6;

/** 문제 추천 요청. 본문 없이 보내도 된다. 플랫폼은 사용자 설정(preferences.platforms)을 따른다 */
export class RecommendBody {
  @ApiPropertyOptional({
    type: 'integer',
    description: '추천 개수',
    minimum: 1,
    maximum: RECOMMEND_COUNT_MAX,
    default: RECOMMEND_COUNT_DEFAULT,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(RECOMMEND_COUNT_MAX)
  count?: number;
}

/** 풀이 분석 요청 */
export class AnalyzeSolutionBody {
  @ApiProperty({
    description: '분석할 내 풀이 기록 id (ULID)',
    example: '01JEXAMPLE0000000000000000',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  recordId: string;
}
