/**
 * 체감 맵기 판정. 투표를 모아 맵기를 올릴지 내릴지 정한다.
 * 기준값은 여기 한 곳에서만 정한다.
 */

/** 이보다 투표가 적으면 판단하지 않는다 (insufficient) */
export const MIN_VOTES = 10;
/** skew 가 +이 값 이상이면 raise, -이 값 이하면 lower */
export const SKEW_THRESHOLD = 0.3;

export const SPICE_VERDICTS = ['raise', 'lower', 'ok', 'insufficient'] as const;
export type SpiceVerdict = (typeof SPICE_VERDICTS)[number];

export interface SpiceVoteCounts {
  easier: number;
  fit: number;
  harder: number;
  total: number;
}

export interface SpiceJudgement {
  /** (harder - easier) / total. 투표가 없으면 0 */
  skew: number;
  verdict: SpiceVerdict;
  /** raise 면 한 단계 위, lower 면 한 단계 아래 (1~5 안). 나머지는 null */
  suggestedSpice: number | null;
}

const MIN_SPICE = 1;
const MAX_SPICE = 5;

export function judgeSpice(
  votes: SpiceVoteCounts,
  spice: number,
): SpiceJudgement {
  const skew =
    votes.total > 0 ? (votes.harder - votes.easier) / votes.total : 0;

  let verdict: SpiceVerdict = 'ok';
  if (votes.total < MIN_VOTES) verdict = 'insufficient';
  else if (skew >= SKEW_THRESHOLD) verdict = 'raise';
  else if (skew <= -SKEW_THRESHOLD) verdict = 'lower';

  let suggestedSpice: number | null = null;
  if (verdict === 'raise') suggestedSpice = Math.min(spice + 1, MAX_SPICE);
  if (verdict === 'lower') suggestedSpice = Math.max(spice - 1, MIN_SPICE);

  return { skew, verdict, suggestedSpice };
}

/** 정렬 순서: 조정이 필요한 것(raise, lower) → ok → insufficient */
export const VERDICT_ORDER: Record<SpiceVerdict, number> = {
  raise: 0,
  lower: 0,
  ok: 1,
  insufficient: 2,
};
