/**
 * 태그별 숙련도(레벨) 계산 (순수 함수). 레벨은 온도와 같은 눈금(0~100)이다.
 *
 * 통과 기록만 쓴다 (실패는 레벨에 넣지 않는다). 같은 문제는 가장 최근 통과 하나만 센다.
 * 태그마다 상태 { sum, weight, solvedCount, day } 를 저장해 두고 이어서 갱신한다.
 *   sum = Σ wᵢ·sᵢ, weight = Σ wᵢ (day 기준으로 감쇠 반영), wᵢ = 2^(−dᵢ/h)
 *   sᵢ: 기록할 때의 문제 온도(스냅샷), dᵢ: 기록 뒤 지난 날 수(KST)
 * 지수 감쇠라 날짜가 Δ일 지나면 sum, weight 에 2^(−Δ/h) 만 곱하면 된다.
 *
 * 레벨 L = α·s_onb + (1 − α)·R
 *   R = (sum' + k·s_onb) / (weight' + k)   (sum', weight': 조회 날짜까지 감쇠한 값)
 *   α = c / (c + solvedCount)              (풀수록 온보딩 비중이 준다, 감쇠 없음)
 *   s_onb: 온보딩 레벨. 오래 안 풀면 weight' 가 줄어 R 이 s_onb 쪽으로 내려간다
 *
 * 전체 기록으로 다시 만들 때(rebuild)도 기록을 시간순으로 applySolve 에 넣으므로
 * 이어서 갱신한 값과 같다.
 *
 * 전체 숙련도는 모든 통과 기록에 붙는 가상의 태그 ALL_TAG_ID 로 같은 식을 쓴다 (withAll).
 */

import { kstDay } from '@/common/utils/kst-date.js';
import { TEMPERATURE_MAX, TEMPERATURE_MIN } from './temperature.js';

export interface TagLevelParams {
  /** 반감기 h (일). 이 날 수가 지난 기록은 절반만 반영한다 */
  halfLifeDays: number;
  /** 기준 레벨(온보딩) 항의 가중치 k (감쇠하지 않는다) */
  baseWeight: number;
  /** 온보딩 비중 c. 태그에서 c 문제를 풀면 온보딩과 기록이 반반 */
  onboardingWeight: number;
  /** 온보딩을 하지 않은 사용자의 온보딩 레벨 */
  defaultOnboarding: number;
}

/** 시작값. 바꾸면 저장된 상태를 전체 기록으로 다시 만들어야 한다 (rebuild) */
export const TAG_LEVEL_PARAMS: Readonly<TagLevelParams> = {
  halfLifeDays: 30,
  baseWeight: 1,
  onboardingWeight: 2,
  defaultOnboarding: 30,
};

/** 전체 숙련도에 쓰는 가상의 태그 id (ULID 형식이지만 만들어지지 않는 값) */
export const ALL_TAG_ID = '0'.repeat(26);

/** 기록의 태그에 ALL 을 더한다 (전체 숙련도도 같은 상태로 갱신하려고) */
export function withAll<T extends { tagIds: string[] }>(snapshot: T): T {
  return { ...snapshot, tagIds: [...snapshot.tagIds, ALL_TAG_ID] };
}

/** 태그 하나의 저장 상태 */
export interface TagLevelState {
  /** Σ wᵢ·sᵢ (day 기준) */
  sum: number;
  /** Σ wᵢ (day 기준) */
  weight: number;
  /** 센 문제 수 (문제당 1) */
  solvedCount: number;
  /** sum, weight 의 기준 날짜 (KST, YYYY-MM-DD) */
  day: string;
  /** 이 태그로 마지막 통과한 시각 */
  lastSolvedAt: Date;
}

/** 통과 기록의 스냅샷 */
export interface SolvedSnapshot {
  /** 기록할 때의 문제 온도 */
  temperature: number;
  /** 기록할 때의 문제 태그 id */
  tagIds: string[];
  createdAt: Date;
}

const DAY_MS = 86_400_000;

/** 두 KST 날짜 사이의 날 수 (to 가 앞이면 0) */
function daysBetween(from: string, to: string): number {
  if (from >= to) return 0;
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );
}

function decayFactor(from: string, to: string, params: TagLevelParams) {
  return 2 ** (-daysBetween(from, to) / params.halfLifeDays);
}

function clampLevel(value: number): number {
  return Math.min(TEMPERATURE_MAX, Math.max(TEMPERATURE_MIN, value));
}

/** 온보딩 레벨 (하지 않았으면 기본값) */
export function onboardingLevel(
  onboarding: number | null,
  params: TagLevelParams = TAG_LEVEL_PARAMS,
): number {
  return clampLevel(onboarding ?? params.defaultOnboarding);
}

/**
 * 통과 기록 하나를 반영한다. 바뀐 태그의 새 상태만 돌려준다 (states 는 바꾸지 않는다).
 * previous: 같은 문제의 이전 최근 통과 기록. 있으면 그 기여분을 빼고 새 기록을 더한다.
 * states 에는 solve·previous 의 태그 상태가 들어 있어야 한다 (없으면 처음 푼 태그로 본다).
 */
export function applySolve(
  states: ReadonlyMap<string, TagLevelState>,
  solve: SolvedSnapshot,
  previous: SolvedSnapshot | null,
  params: TagLevelParams = TAG_LEVEL_PARAMS,
): Map<string, TagLevelState> {
  const day = kstDay(solve.createdAt);
  const newTags = new Set(solve.tagIds);
  const oldTags = new Set(previous?.tagIds ?? []);

  const updated = new Map<string, TagLevelState>();
  for (const tagId of new Set([...oldTags, ...newTags])) {
    const prev = states.get(tagId);
    if (!prev && !newTags.has(tagId)) continue; // 뺄 상태가 없다
    // 오늘까지 감쇠
    const f = prev ? decayFactor(prev.day, day, params) : 1;
    const next: TagLevelState = prev
      ? {
          sum: prev.sum * f,
          weight: prev.weight * f,
          solvedCount: prev.solvedCount,
          day: prev.day > day ? prev.day : day,
          lastSolvedAt: prev.lastSolvedAt,
        }
      : {
          sum: 0,
          weight: 0,
          solvedCount: 0,
          day,
          lastSolvedAt: solve.createdAt,
        };

    if (previous && oldTags.has(tagId) && next.solvedCount > 0) {
      const w = decayFactor(kstDay(previous.createdAt), next.day, params);
      next.sum -= w * previous.temperature;
      next.weight -= w;
      next.solvedCount -= 1;
    }
    if (newTags.has(tagId)) {
      const w = decayFactor(day, next.day, params);
      next.sum += w * solve.temperature;
      next.weight += w;
      next.solvedCount += 1;
      if (solve.createdAt > next.lastSolvedAt) {
        next.lastSolvedAt = solve.createdAt;
      }
    }
    // 빼고 남은 부동소수 오차 정리
    if (next.solvedCount === 0 || next.weight < 1e-9) {
      next.sum = 0;
      next.weight = 0;
    }
    updated.set(tagId, next);
  }
  return updated;
}

/** 통과 기록 (전체 재계산용). problemId 로 같은 문제를 찾는다 */
export interface SolvedAttempt extends SolvedSnapshot {
  problemId: string;
}

/** 전체 통과 기록으로 상태를 다시 만든다. 시간순으로 applySolve 에 넣는다 */
export function rebuild(
  attempts: SolvedAttempt[],
  params: TagLevelParams = TAG_LEVEL_PARAMS,
): Map<string, TagLevelState> {
  const sorted = [...attempts].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );
  const states = new Map<string, TagLevelState>();
  const latestByProblem = new Map<string, SolvedAttempt>();
  for (const attempt of sorted) {
    const previous = latestByProblem.get(attempt.problemId) ?? null;
    for (const [tagId, state] of applySolve(
      states,
      attempt,
      previous,
      params,
    )) {
      states.set(tagId, state);
    }
    latestByProblem.set(attempt.problemId, attempt);
  }
  return states;
}

/** 온보딩 비중 α = c / (c + 센 문제 수), 0~1. 상태가 없으면 1 */
export function onboardingShare(
  state: TagLevelState | undefined,
  params: TagLevelParams = TAG_LEVEL_PARAMS,
): number {
  const n = state?.solvedCount ?? 0;
  return params.onboardingWeight / (params.onboardingWeight + n);
}

/** 저장 상태로 now 시점의 레벨을 계산한다. 상태가 없거나 센 문제가 없으면 온보딩 레벨 */
export function levelFrom(
  state: TagLevelState | undefined,
  onboarding: number | null,
  now = new Date(),
  params: TagLevelParams = TAG_LEVEL_PARAMS,
): number {
  const base = onboardingLevel(onboarding, params);
  if (!state || state.solvedCount === 0) return base;

  const f = decayFactor(state.day, kstDay(now), params);
  const k = params.baseWeight;
  const recordLevel = (state.sum * f + k * base) / (state.weight * f + k);
  const alpha = onboardingShare(state, params);
  return clampLevel(alpha * base + (1 - alpha) * recordLevel);
}
