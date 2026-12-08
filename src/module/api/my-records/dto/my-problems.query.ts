import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PageQuery } from '@/common/pagination/page.query.js';

export const MY_RECORD_STATUSES = ['solved', 'in_progress', 'failed'] as const;
export type MyRecordStatus = (typeof MY_RECORD_STATUSES)[number];

export const MY_PROBLEM_SORTS = ['lastAttemptedAt', 'firstSolvedAt'] as const;
export type MyProblemSort = (typeof MY_PROBLEM_SORTS)[number];

/** 내 풀이 기록 목록 쿼리. page, size 는 PageQuery */
export class MyProblemsQuery extends PageQuery {
  @ApiPropertyOptional({
    enum: MY_RECORD_STATUSES,
    description:
      'solved: 통과한 문제, in_progress: 통과 없이 진행 중인 풀이가 있는 문제, failed: 실패 기록만 있는 문제. 생략하면 모두',
  })
  @IsOptional()
  @IsIn(MY_RECORD_STATUSES)
  status?: MyRecordStatus;

  @ApiPropertyOptional({
    enum: MY_PROBLEM_SORTS,
    default: 'lastAttemptedAt',
    description: '최신이 먼저. firstSolvedAt 이면 못 푼 문제는 뒤로',
  })
  @IsOptional()
  @IsIn(MY_PROBLEM_SORTS)
  sort: MyProblemSort = 'lastAttemptedAt';
}
