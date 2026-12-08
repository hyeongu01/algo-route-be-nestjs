import { ApiProperty } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import type { Attempt } from '@/lib/prisma/generated/client.js';
import type { TemperatureVoteValue } from '@/lib/prisma/generated/enums.js';
import {
  toAttempt,
  toListItem,
  toMyStatus,
  type AttemptWithAnalysis,
  type ProblemWithTags,
} from '@/module/api/problems/problem.mapper.js';
import {
  AttemptResponse,
  MyProblemStatusResponse,
  ProblemListItemResponse,
} from '@/module/api/problems/type/problem.response.type.js';

export class MyProblemRecordSummaryResponse {
  @ApiProperty({ type: DateResponse, description: '첫 시도 시각' })
  firstAttemptedAt: DateResponse;

  @ApiProperty({
    type: DateResponse,
    nullable: true,
    description: '첫 통과 시각. 이 날짜(KST)가 "푼 날"이다. 통과가 없으면 null',
  })
  firstSolvedAt: DateResponse | null;

  @ApiProperty({
    type: DateResponse,
    nullable: true,
    description: '마지막 통과 시각. 통과가 없으면 null',
  })
  lastSolvedAt: DateResponse | null;

  @ApiProperty({
    type: AttemptResponse,
    description: '대표 기록: 통과한 시도 중 최신, 없으면 최신 시도',
  })
  lastAttempt: AttemptResponse;
}

export interface MyProblemAggregate {
  firstAttemptedAt: Date;
  firstSolvedAt: Date | null;
  lastSolvedAt: Date | null;
}

export class MyProblemItemResponse extends ProblemListItemResponse {
  @ApiProperty({
    type: MyProblemStatusResponse,
    description: '내 풀이 상태 (이 목록에서는 항상 있음)',
  })
  declare my: MyProblemStatusResponse;

  @ApiProperty({ type: MyProblemRecordSummaryResponse })
  record: MyProblemRecordSummaryResponse;

  /** attempts: 이 문제의 내 시도(최신순) */
  static from(
    problem: ProblemWithTags,
    attempts: Pick<Attempt, 'result' | 'createdAt'>[],
    vote: TemperatureVoteValue | null,
    agg: MyProblemAggregate,
    lastAttempt: AttemptWithAnalysis,
  ): MyProblemItemResponse {
    return Object.assign(toListItem(problem, attempts, vote), {
      my: toMyStatus(attempts, vote),
      record: {
        firstAttemptedAt: DateResponse.from(agg.firstAttemptedAt),
        firstSolvedAt: agg.firstSolvedAt
          ? DateResponse.from(agg.firstSolvedAt)
          : null,
        lastSolvedAt: agg.lastSolvedAt
          ? DateResponse.from(agg.lastSolvedAt)
          : null,
        lastAttempt: toAttempt(lastAttempt),
      },
    });
  }
}
