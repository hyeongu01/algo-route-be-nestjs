import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PageQuery } from '@/common/pagination/page.query.js';
import { Platform } from '@/lib/prisma/generated/enums.js';

export const MY_STATUSES = ['solved', 'failed', 'unsolved'] as const;
export type MyStatus = (typeof MY_STATUSES)[number];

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
      '태그 slug. 여러 개면 모두 가진 문제만 (tags=dp&tags=greedy 또는 tags=dp,greedy)',
  })
  @IsOptional()
  @Transform(toStringArray)
  @IsString({ each: true })
  tags?: string[];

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
