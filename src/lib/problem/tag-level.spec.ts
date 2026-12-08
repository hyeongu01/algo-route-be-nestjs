import { addDays, kstDay } from '@/common/utils/kst-date.js';
import {
  ALL_TAG_ID,
  applySolve,
  onboardingShare,
  withAll,
  levelFrom,
  rebuild,
  type SolvedAttempt,
  TAG_LEVEL_PARAMS,
  type TagLevelState,
} from './tag-level.js';

const now = new Date('2026-12-08T03:00:00Z'); // KST 12:00
/** now 에서 days 일 전 KST 정오 */
const daysAgo = (days: number) =>
  new Date(`${addDays(kstDay(now), -days)}T03:00:00Z`);

let seq = 0;
const solve = (over: Partial<SolvedAttempt> = {}): SolvedAttempt => ({
  problemId: `p${++seq}`,
  temperature: 60,
  tagIds: ['dp'],
  createdAt: now,
  ...over,
});
/** 온도 60 문제를 days 일 전에 n개 통과 */
const solvedN = (n: number, days = 0) =>
  Array.from({ length: n }, () => solve({ createdAt: daysAgo(days) }));

const dpLevel = (
  attempts: SolvedAttempt[],
  onboarding: number | null = 30,
  at = now,
) => levelFrom(rebuild(attempts).get('dp'), onboarding, at);

/** 식을 그대로 계산한 값 (문제당 최근 통과 하나) */
function direct(
  attempts: SolvedAttempt[],
  tagId: string,
  base: number,
  at = now,
): number {
  const latest = new Map<string, SolvedAttempt>();
  for (const a of attempts) {
    const prev = latest.get(a.problemId);
    if (!prev || a.createdAt >= prev.createdAt) latest.set(a.problemId, a);
  }
  const {
    halfLifeDays: h,
    baseWeight: k,
    onboardingWeight: c,
  } = TAG_LEVEL_PARAMS;
  let sum = 0;
  let weight = 0;
  let n = 0;
  for (const a of latest.values()) {
    if (!a.tagIds.includes(tagId)) continue;
    const d =
      (Date.parse(`${kstDay(at)}T00:00:00Z`) -
        Date.parse(`${kstDay(a.createdAt)}T00:00:00Z`)) /
      86_400_000;
    const w = 2 ** (-d / h);
    sum += w * a.temperature;
    weight += w;
    n += 1;
  }
  if (n === 0) return base;
  const alpha = c / (c + n);
  return alpha * base + (1 - alpha) * ((sum + k * base) / (weight + k));
}

describe('tag level', () => {
  it('예시 표: 온보딩 30, 온도 60 을 오늘 n개 통과', () => {
    expect(dpLevel([])).toBe(30);
    expect(dpLevel(solvedN(1))).toBeCloseTo(35, 5);
    expect(dpLevel(solvedN(3))).toBeCloseTo(43.5, 5);
    expect(dpLevel(solvedN(10))).toBeCloseTo(52.727, 2);
  });

  it('오래 안 풀면 온보딩 쪽으로 내려간다', () => {
    const states = rebuild(solvedN(10));
    const later = (days: number) =>
      levelFrom(
        states.get('dp'),
        30,
        new Date(now.getTime() + days * 86_400_000),
      );
    expect(later(90)).toBeCloseTo(43.889, 2);
    expect(later(900)).toBeCloseTo(30, 0);
  });

  it('상태가 없으면 온보딩 레벨, 온보딩이 없으면 기본값', () => {
    expect(levelFrom(undefined, 45, now)).toBe(45);
    expect(levelFrom(undefined, null, now)).toBe(
      TAG_LEVEL_PARAMS.defaultOnboarding,
    );
    expect(dpLevel(solvedN(1), null)).toBeCloseTo(35, 5);
  });

  it('같은 문제를 다시 풀면 이전 기록을 빼고 새 기록을 더한다', () => {
    const again = [
      solve({ problemId: 'x', temperature: 20, createdAt: daysAgo(10) }),
      solve({ problemId: 'x', temperature: 60 }),
    ];
    expect(dpLevel(again)).toBeCloseTo(35, 5);
    expect(rebuild(again).get('dp')?.solvedCount).toBe(1);
  });

  it('다시 풀 때 스냅샷 태그가 바뀌었으면 이전 태그에서 빼고 새 태그에 더한다', () => {
    const states = rebuild([
      solve({ problemId: 'x', tagIds: ['dp'], createdAt: daysAgo(5) }),
      solve({ problemId: 'x', tagIds: ['greedy'] }),
    ]);
    expect(states.get('dp')).toMatchObject({
      solvedCount: 0,
      sum: 0,
      weight: 0,
    });
    expect(levelFrom(states.get('dp'), 30, now)).toBe(30);
    expect(levelFrom(states.get('greedy'), 30, now)).toBeCloseTo(35, 5);
  });

  it('lastSolvedAt 은 그 태그로 마지막 통과한 시각', () => {
    const states = rebuild([
      solve({ createdAt: daysAgo(3) }),
      solve({ createdAt: daysAgo(1), tagIds: ['dp', 'greedy'] }),
      solve({ createdAt: daysAgo(2), tagIds: ['greedy'] }),
    ]);
    expect(states.get('dp')?.lastSolvedAt).toEqual(daysAgo(1));
    expect(states.get('greedy')?.lastSolvedAt).toEqual(daysAgo(1));
  });

  it('applySolve 는 바뀐 태그의 새 상태만 돌려주고 입력을 바꾸지 않는다', () => {
    const states = rebuild([solve({ tagIds: ['dp'] })]);
    const before = structuredClone(states.get('dp'));
    const updated = applySolve(states, solve({ tagIds: ['greedy'] }), null);
    expect([...updated.keys()]).toEqual(['greedy']);
    expect(states.get('dp')).toEqual(before);
  });

  it('하루씩 이어서 갱신한 값 = 전체 재계산 = 식으로 직접 계산', () => {
    // 여러 날에 걸쳐 같은 문제를 다시 풀기도 하고 태그도 섞인 기록
    const history: SolvedAttempt[] = [];
    const tags = [['dp'], ['dp', 'greedy'], ['greedy'], ['graph', 'dp']];
    for (let i = 0; i < 40; i += 1) {
      history.push(
        solve({
          problemId: `q${i % 13}`,
          temperature: (i * 37) % 101,
          tagIds: tags[i % tags.length],
          createdAt: daysAgo(80 - i * 2),
        }),
      );
    }

    // 이어서 갱신: 하나씩 applySolve (저장하는 쪽과 같은 흐름)
    const stored = new Map<string, TagLevelState>();
    const latest = new Map<string, SolvedAttempt>();
    for (const a of history) {
      const updated = applySolve(stored, a, latest.get(a.problemId) ?? null);
      for (const [tagId, s] of updated) stored.set(tagId, s);
      latest.set(a.problemId, a);
    }
    const rebuilt = rebuild(history);

    for (const tagId of ['dp', 'greedy', 'graph']) {
      const expected = direct(history, tagId, 40);
      expect(levelFrom(stored.get(tagId), 40, now)).toBeCloseTo(expected, 6);
      expect(levelFrom(rebuilt.get(tagId), 40, now)).toBeCloseTo(expected, 6);
    }
  });
});

describe('전체 숙련도 (ALL)', () => {
  it('withAll 로 모든 기록이 ALL 에 들어가고, 같은 문제 재통과도 한 번만 센다', () => {
    const states = rebuild(
      [
        solve({ problemId: 'x', tagIds: ['dp'], createdAt: daysAgo(3) }),
        solve({ problemId: 'x', tagIds: ['dp'] }),
        solve({ tagIds: ['greedy'] }),
        solve({ tagIds: [] }),
      ].map(withAll),
    );
    expect(states.get(ALL_TAG_ID)?.solvedCount).toBe(3);
    expect(states.get('dp')?.solvedCount).toBe(1);
  });

  it('온보딩 비중 α = 2/(2+n), 기록이 없으면 1', () => {
    expect(onboardingShare(undefined)).toBe(1);
    const states = rebuild(solvedN(3).map(withAll));
    expect(onboardingShare(states.get(ALL_TAG_ID))).toBeCloseTo(0.4, 5);
  });
});
