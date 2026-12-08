import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsOptional, IsString } from 'class-validator';
import { toStringArray } from '@/lib/problem/tag-filter.query.js';

/** 내 태그별 숙련도 조회 */
export class TagLevelsQuery {
  @ApiPropertyOptional({
    type: [String],
    description:
      '태그 slug (tags=dp&tags=greedy 또는 tags=dp,greedy). 없으면 모든 태그. 없는 slug 는 무시한다',
  })
  @IsOptional()
  @Transform(toStringArray)
  @IsString({ each: true })
  @ArrayMaxSize(100)
  tags?: string[];
}
