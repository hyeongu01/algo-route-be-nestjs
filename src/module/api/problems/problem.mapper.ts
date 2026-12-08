import { DateResponse } from '@/common/type/date.response.type.js';
import type {
  Attempt,
  AttemptAnalysis,
  AttemptDraft,
  Problem,
  Tag,
} from '@/lib/prisma/generated/client.js';
import { AnalysisResponse } from '@/module/api/ai-features/type/analysis.response.type.js';
import type { TemperatureVoteValue } from '@/lib/prisma/generated/enums.js';
import type { MyStatus } from './dto/problem-list.query.js';
import type {
  AttemptResponse,
  CurrentAttemptResponse,
  MyProblemRecordResponse,
  MyProblemStatusResponse,
  ProblemDetailResponse,
  ProblemListItemResponse,
} from './type/problem.response.type.js';

export type ProblemWithTags = Problem & { tags: { tag: Tag }[] };
type AttemptSummary = Pick<Attempt, 'result' | 'createdAt'>;
/** 응답에 쓰는 풀이 기록. aiAnalysis 를 include 해야 한다 (빠뜨리면 타입 에러) */
export type AttemptWithAnalysis = Attempt & {
  aiAnalysis: AttemptAnalysis | null;
};

/**
 * 완료 기록과 진행 중 풀이로 상태를 정한다. 우선순위 solved > in_progress > failed > unsolved.
 * attempts 는 최신순이어야 한다. vote: 내 체감 온도 투표 (없으면 null). inProgress: 진행 중 풀이가 있음
 */
export function toMyStatus(
  attempts: AttemptSummary[],
  vote: TemperatureVoteValue | null = null,
  inProgress = false,
): MyProblemStatusResponse {
  let status: MyStatus = 'unsolved';
  if (attempts.some((a) => a.result === 'solved')) status = 'solved';
  else if (inProgress) status = 'in_progress';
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

/** 목록·상세 공통 필드 (my 제외). AI 추천 응답에도 쓴다 */
/** ProblemSummaryResponse 와 같은 모양 (클래스가 아닌 평범한 객체라 펼쳐 쓸 수 있다) */
export type ProblemSummary = Omit<ProblemListItemResponse, 'my'>;

export function toProblemSummary(problem: ProblemWithTags): ProblemSummary {
  return {
    id: problem.id,
    platform: problem.platform,
    externalId: problem.externalId,
    title: problem.title,
    url: problem.url,
    temperature: problem.temperature,
    tags: problem.tags.map(({ tag }) => ({ slug: tag.slug, name: tag.name })),
  };
}

/**
 * attempts: 로그인 사용자의 이 문제 완료 기록(최신순). 비로그인이면 null. vote: 내 투표.
 * inProgress: 진행 중 풀이가 있음
 */
export function toListItem(
  problem: ProblemWithTags,
  attempts: AttemptSummary[] | null,
  vote: TemperatureVoteValue | null = null,
  inProgress = false,
): ProblemListItemResponse {
  return {
    ...toProblemSummary(problem),
    my: attempts ? toMyStatus(attempts, vote, inProgress) : null,
  };
}

/**
 * attempts: 로그인 사용자의 이 문제 완료 기록 전체(최신순). 비로그인이면 null. vote: 내 투표.
 * draft: 진행 중 풀이 (없으면 null)
 */
export function toDetail(
  problem: ProblemWithTags,
  attempts: AttemptWithAnalysis[] | null,
  vote: TemperatureVoteValue | null = null,
  draft: AttemptDraft | null = null,
): ProblemDetailResponse {
  const my: MyProblemRecordResponse | null = attempts
    ? Object.assign(toMyStatus(attempts, vote, draft !== null), {
        attempts: attempts.map(toAttempt),
        currentAttempt: draft ? toCurrentAttempt(draft) : null,
      })
    : null;
  return {
    // summary·constraints 는 AI 풀이 평가 문맥이라 내보내지 않는다
    ...toProblemSummary(problem),
    my,
  };
}

export function toCurrentAttempt(draft: AttemptDraft): CurrentAttemptResponse {
  return {
    id: draft.id,
    language: draft.language,
    code: draft.code,
    memo: draft.memo,
    seconds: draft.seconds,
    createdAt: DateResponse.from(draft.createdAt),
    updatedAt: DateResponse.from(draft.updatedAt),
  };
}

export function toAttempt(attempt: AttemptWithAnalysis): AttemptResponse {
  return {
    id: attempt.id,
    result: attempt.result,
    language: attempt.language,
    code: attempt.code,
    memo: attempt.memo,
    seconds: attempt.seconds,
    blocker: attempt.blocker,
    createdAt: DateResponse.from(attempt.createdAt),
    aiAnalysis: attempt.aiAnalysis
      ? AnalysisResponse.from(attempt.aiAnalysis)
      : null,
  };
}
