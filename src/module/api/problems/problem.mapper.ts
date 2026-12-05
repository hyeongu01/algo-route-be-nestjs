import { DateResponse } from '@/common/type/date.response.type.js';
import { parseProblemMeta } from '@/lib/problem/problem-meta.js';
import type { Attempt, Problem, Tag } from '@/lib/prisma/generated/client.js';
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
 * attempts 는 최신순이어야 한다.
 */
export function toMyStatus(
  attempts: AttemptSummary[],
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

/** attempts: 로그인 사용자의 이 문제 기록(최신순). 비로그인이면 null */
export function toListItem(
  problem: ProblemWithTags,
  attempts: AttemptSummary[] | null,
): ProblemListItemResponse {
  return {
    ...toProblemFields(problem),
    my: attempts ? toMyStatus(attempts) : null,
  };
}

/** attempts: 로그인 사용자의 이 문제 기록 전체(최신순). 비로그인이면 null */
export function toDetail(
  problem: ProblemWithTags,
  attempts: Attempt[] | null,
): ProblemDetailResponse {
  const my: MyProblemRecordResponse | null = attempts
    ? Object.assign(toMyStatus(attempts), {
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
