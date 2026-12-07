/**
 * 체감 온도 판정. 투표를 모아 온도를 올릴지 내릴지 정한다.
 * 기준값은 여기 한 곳에서만 정한다.
 */
import {
  TEMPERATURE_MAX,
  TEMPERATURE_MIN,
  TEMPERATURE_STEP,
} from '@/lib/problem/temperature.js';

/** 이보다 투표가 적으면 판단하지 않는다 (insufficient) */
export const MIN_VOTES = 10;
/** skew 가 +이 값 이상이면 raise, -이 값 이하면 lower */
export const SKEW_THRESHOLD = 0.3;

export const TEMPERATURE_VERDICTS = [
  'raise',
  'lower',
  'ok',
  'insufficient',
] as const;
export type TemperatureVerdict = (typeof TEMPERATURE_VERDICTS)[number];

export interface TemperatureVoteCounts {
  easier: number;
  fit: number;
  harder: number;
  total: number;
}

export interface TemperatureJudgement {
  /** (harder - easier) / total. 투표가 없으면 0 */
  skew: number;
  verdict: TemperatureVerdict;
  /** raise 면 TEMPERATURE_STEP 만큼 위, lower 면 아래 (0~100 안). 나머지는 null */
  suggestedTemperature: number | null;
}

export function judgeTemperature(
  votes: TemperatureVoteCounts,
  temperature: number,
): TemperatureJudgement {
  const skew =
    votes.total > 0 ? (votes.harder - votes.easier) / votes.total : 0;

  let verdict: TemperatureVerdict = 'ok';
  if (votes.total < MIN_VOTES) verdict = 'insufficient';
  else if (skew >= SKEW_THRESHOLD) verdict = 'raise';
  else if (skew <= -SKEW_THRESHOLD) verdict = 'lower';

  let suggestedTemperature: number | null = null;
  if (verdict === 'raise')
    suggestedTemperature = Math.min(
      temperature + TEMPERATURE_STEP,
      TEMPERATURE_MAX,
    );
  if (verdict === 'lower')
    suggestedTemperature = Math.max(
      temperature - TEMPERATURE_STEP,
      TEMPERATURE_MIN,
    );

  return { skew, verdict, suggestedTemperature };
}

/** 정렬 순서: 조정이 필요한 것(raise, lower) → ok → insufficient */
export const VERDICT_ORDER: Record<TemperatureVerdict, number> = {
  raise: 0,
  lower: 0,
  ok: 1,
  insufficient: 2,
};
