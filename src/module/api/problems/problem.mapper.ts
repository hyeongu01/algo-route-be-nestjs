import { DateResponse } from '@/common/type/date.response.type.js';
import { parseProblemMeta } from '@/lib/problem/problem-meta.js';
import type { Attempt, Problem, Tag } from '@/lib/prisma/generated/client.js';
import type { SpiceVoteValue } from '@/lib/prisma/generated/enums.js';
import type { MyStatus } from './dto/problem-list.query.js';
import type {
  AttemptResponse,
  MyProblemRecordResponse,
  MyProblemStatusResponse,
  ProblemDetailResponse,
  ProblemListItemResponse,
} from './type/problem.response.type.js';

export type ProblemWithTags = Problem & { tags: { tag: Tag }[] };
type AttemptSummary = Pick<Attempt, 'result' | 'createdAt'>;

/**
 * 풀이 기록으로 상태를 정한다. 통과가 한 번이라도 있으면 solved.
 * attempts 는 최신순이어야 한다. vote: 내 체감 맵기 투표 (없으면 null)
 */
export function toMyStatus(
  attempts: AttemptSummary[],
  vote: SpiceVoteValue | null = null,
): MyProblemStatusResponse {
  let status: MyStatus = 'unsolved';
  if (attempts.some((a) => a.result === 'solved')) status = 'solved';
  else if (attempts.length > 0) status = 'failed';

  return {
    status,
    attemptCount: attempts.length,
    lastAttemptedAt: attempts[0]
      ? DateResponse.from(attempts[0].createdAt)
      : null,
    myVote: vote,
  };
}

/** 목록·상세 공통 필드 (my 제외) */
type ProblemFields = Omit<ProblemListItemResponse, 'my'>;

function toProblemFields(problem: ProblemWithTags): ProblemFields {
  return {
    id: problem.id,
    platform: problem.platform,
    externalId: problem.externalId,
    title: problem.title,
    url: problem.url,
    spice: problem.spice,
    tags: problem.tags.map(({ tag }) => ({ slug: tag.slug, name: tag.name })),
    leetcode:
      problem.platform === 'leetcode'
        ? parseProblemMeta('leetcode', problem.meta)
        : null,
    programmers:
      problem.platform === 'programmers'
        ? parseProblemMeta('programmers', problem.meta)
        : null,
  };
}

/** attempts: 로그인 사용자의 이 문제 기록(최신순). 비로그인이면 null. vote: 내 투표 */
export function toListItem(
  problem: ProblemWithTags,
  attempts: AttemptSummary[] | null,
  vote: SpiceVoteValue | null = null,
): ProblemListItemResponse {
  return {
    ...toProblemFields(problem),
    my: attempts ? toMyStatus(attempts, vote) : null,
  };
}

/** attempts: 로그인 사용자의 이 문제 기록 전체(최신순). 비로그인이면 null. vote: 내 투표 */
export function toDetail(
  problem: ProblemWithTags,
  attempts: Attempt[] | null,
  vote: SpiceVoteValue | null = null,
): ProblemDetailResponse {
  const my: MyProblemRecordResponse | null = attempts
    ? Object.assign(toMyStatus(attempts, vote), {
        attempts: attempts.map(toAttempt),
      })
    : null;
  return {
    ...toProblemFields(problem),
    summary: problem.summary,
    constraints: problem.constraints,
    my,
  };
}

export function toAttempt(attempt: Attempt): AttemptResponse {
  return {
    id: attempt.id,
    result: attempt.result,
    language: attempt.language,
    code: attempt.code,
    memo: attempt.memo,
    seconds: attempt.seconds,
    blocker: attempt.blocker,
    createdAt: DateResponse.from(attempt.createdAt),
  };
}
