import { ApiProperty } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import type { Attempt, AttemptDraft } from '@/lib/prisma/generated/client.js';
import type { TemperatureVoteValue } from '@/lib/prisma/generated/enums.js';
import {
  toAttempt,
  toCurrentAttempt,
  toListItem,
  toMyStatus,
  type AttemptWithAnalysis,
  type ProblemWithTags,
} from '@/module/api/problems/problem.mapper.js';
import {
  AttemptResponse,
  CurrentAttemptResponse,
  MyProblemStatusResponse,
  ProblemListItemResponse,
} from '@/module/api/problems/type/problem.response.type.js';

export class MyProblemRecordSummaryResponse {
  @ApiProperty({
    type: DateResponse,
    nullable: true,
    description: '첫 완료 기록 시각. 진행 중 풀이만 있으면 null',
  })
  firstAttemptedAt: DateResponse | null;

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
    nullable: true,
    description:
      '대표 기록: 통과한 시도 중 최신, 없으면 최신 시도. 진행 중 풀이만 있으면 null',
  })
  lastAttempt: AttemptResponse | null;

  @ApiProperty({
    type: CurrentAttemptResponse,
    nullable: true,
    description: '진행 중인 풀이. 없으면 null',
  })
  currentAttempt: CurrentAttemptResponse | null;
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

  /**
   * attempts: 이 문제의 내 완료 기록(최신순). agg·lastAttempt: 완료 기록이 없으면 null.
   * draft: 진행 중 풀이 (없으면 null)
   */
  static from(
    problem: ProblemWithTags,
    attempts: Pick<Attempt, 'result' | 'createdAt'>[],
    vote: TemperatureVoteValue | null,
    agg: MyProblemAggregate | null,
    lastAttempt: AttemptWithAnalysis | null,
    draft: AttemptDraft | null = null,
  ): MyProblemItemResponse {
    const my = toMyStatus(attempts, vote, draft !== null);
    return Object.assign(toListItem(problem, attempts, vote), {
      my,
      record: {
        firstAttemptedAt: agg ? DateResponse.from(agg.firstAttemptedAt) : null,
        firstSolvedAt: agg?.firstSolvedAt
          ? DateResponse.from(agg.firstSolvedAt)
          : null,
        lastSolvedAt: agg?.lastSolvedAt
          ? DateResponse.from(agg.lastSolvedAt)
          : null,
        lastAttempt: lastAttempt ? toAttempt(lastAttempt) : null,
        currentAttempt: draft ? toCurrentAttempt(draft) : null,
      },
    });
  }
}
