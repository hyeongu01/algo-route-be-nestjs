import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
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
import { TagFilterPageQuery } from '@/lib/problem/tag-filter.query.js';
import { Platform } from '@/lib/prisma/generated/enums.js';
import { TEMPERATURE_MAX, TEMPERATURE_MIN } from '@/lib/problem/temperature.js';

/** 내 풀이 상태. 우선순위 solved > in_progress > failed > unsolved */
export const MY_STATUSES = [
  'solved',
  'in_progress',
  'failed',
  'unsolved',
] as const;
export type MyStatus = (typeof MY_STATUSES)[number];

export const PROBLEM_SORTS = [
  'temperature-asc',
  'temperature-desc',
  'title',
] as const;
export type ProblemSort = (typeof PROBLEM_SORTS)[number];

/** 문제 목록 쿼리. page, size, tags, tagsMatch 는 TagFilterPageQuery */
export class ProblemListQuery extends TagFilterPageQuery {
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
    type: 'integer',
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
    description: '온도 이상 (포함)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(TEMPERATURE_MIN)
  @Max(TEMPERATURE_MAX)
  temperatureMin?: number;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
    description:
      '온도 이하 (포함). temperatureMin 보다 작으면 결과가 비어 있다',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(TEMPERATURE_MIN)
  @Max(TEMPERATURE_MAX)
  temperatureMax?: number;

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
      '내 풀이 상태. solved: 통과 기록이 있음, in_progress: 통과 없이 진행 중인 풀이가 있음, failed: 실패 기록만 있음, unsolved: 기록·진행 중 풀이 없음. 로그인하지 않으면 모든 문제가 unsolved 다',
  })
  @IsOptional()
  @IsIn(MY_STATUSES)
  status?: MyStatus;

  @ApiPropertyOptional({ enum: PROBLEM_SORTS, default: 'temperature-asc' })
  @IsOptional()
  @IsIn(PROBLEM_SORTS)
  sort: ProblemSort = 'temperature-asc';
}
