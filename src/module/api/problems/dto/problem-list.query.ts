import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQuery } from '@/common/pagination/page.query.js';
import { Platform } from '@/lib/prisma/generated/enums.js';

export const MY_STATUSES = ['solved', 'failed', 'unsolved'] as const;
export type MyStatus = (typeof MY_STATUSES)[number];

export const TAGS_MATCHES = ['all', 'any'] as const;
export type TagsMatch = (typeof TAGS_MATCHES)[number];

export const PROBLEM_SORTS = ['spice-asc', 'spice-desc', 'title'] as const;
export type ProblemSort = (typeof PROBLEM_SORTS)[number];

/** tags=a&tags=b 와 tags=a,b 를 모두 받는다 */
const toStringArray = ({ value }: { value: unknown }): unknown => {
  const list = Array.isArray(value) ? value : [value];
  return list
    .flatMap((v) => (typeof v === 'string' ? v.split(',') : [v]))
    .map((v) => (typeof v === 'string' ? v.trim() : v))
    .filter((v) => v !== '');
};

/** 문제 목록 쿼리. page, size 는 PageQuery */
export class ProblemListQuery extends PageQuery {
  @ApiPropertyOptional({ enum: Platform, enumName: 'Platform' })
  @IsOptional()
  @IsEnum(Platform)
  platform?: Platform;

  @ApiPropertyOptional({
    description: '제목 검색 (부분 일치, 대소문자 무시)',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    type: [String],
    description:
      '태그 slug (tags=dp&tags=greedy 또는 tags=dp,greedy). 여러 개일 때 맞추는 방식은 tagsMatch',
  })
  @IsOptional()
  @Transform(toStringArray)
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional({
    enum: TAGS_MATCHES,
    default: 'all',
    description: 'all: tags 를 모두 가진 문제, any: 하나라도 가진 문제',
  })
  @IsOptional()
  @IsIn(TAGS_MATCHES)
  tagsMatch: TagsMatch = 'all';

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 5,
    description: '맵기 이상 (포함)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  spiceMin?: number;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 5,
    description: '맵기 이하 (포함). spiceMin 보다 작으면 결과가 비어 있다',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  spiceMax?: number;

  @ApiPropertyOptional({
    description: '뺄 문제 id (ULID). 상세 화면에서 지금 문제를 빼고 추천할 때',
    maxLength: 26,
  })
  @IsOptional()
  @IsString()
  @MaxLength(26)
  exclude?: string;

  @ApiPropertyOptional({
    enum: MY_STATUSES,
    description:
      '내 풀이 상태. solved: 통과 기록이 있음, failed: 기록은 있지만 통과 없음, unsolved: 기록 없음. 로그인하지 않으면 모든 문제가 unsolved 다',
  })
  @IsOptional()
  @IsIn(MY_STATUSES)
  status?: MyStatus;

  @ApiPropertyOptional({ enum: PROBLEM_SORTS, default: 'spice-asc' })
  @IsOptional()
  @IsIn(PROBLEM_SORTS)
  sort: ProblemSort = 'spice-asc';
}
