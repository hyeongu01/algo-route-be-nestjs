import {
  computeMyStats,
  type MyStatsInput,
  type SolvedProblemInput,
} from './my-stats.calc.js';

const TODAY = '2026-12-07';
const opts = { today: TODAY, heatmapWeeks: 2 };
const tags = [
  { slug: 'dp', name: 'DP', problemCount: 4 },
  { slug: 'graph', name: '그래프', problemCount: 2 },
];

const solved = (
  id: string,
  firstSolvedAt: string,
  over: Partial<SolvedProblemInput> = {},
): SolvedProblemInput => ({
  problemId: id,
  platform: 'leetcode',
  temperature: 10,
  tagSlugs: [],
  firstSolvedAt: new Date(firstSolvedAt),
  lastSolvedAt: new Date(firstSolvedAt),
  ...over,
});

const input = (over: Partial<MyStatsInput> = {}): MyStatsInput => ({
  solved: [],
  attempted: 0,
  totalProblems: 6,
  tags,
  ...over,
});

describe('computeMyStats', () => {
  it('푼 문제가 없으면 0 과 빈 목록, 태그는 unsolved 만', () => {
    const res = computeMyStats(input(), opts);

    expect(res).toMatchObject({
      today: TODAY,
      solved: 0,
      score: 0,
      streak: 0,
      activeDays: 0,
      weeklySolved: 0,
      temperature: null,
      daily: [],
      byBand: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      byPlatform: { leetcode: 0, programmers: 0 },
    });
    expect(res.topics).toEqual([
      {
        tag: { slug: 'dp', name: 'DP' },
        solved: 0,
        unsolved: 4,
        lastSolvedAt: null,
      },
      {
        tag: { slug: 'graph', name: '그래프' },
        solved: 0,
        unsolved: 2,
        lastSolvedAt: null,
      },
    ]);
  });

  it('구간별·플랫폼별 개수와 점수', () => {
    const res = computeMyStats(
      input({
        solved: [
          solved('a', '2026-12-07T01:00:00Z', { temperature: 10 }),
          solved('b', '2026-12-07T02:00:00Z', {
            temperature: 90,
            platform: 'programmers',
          }),
          solved('c', '2026-12-07T03:00:00Z', { temperature: 70 }),
        ],
        attempted: 4,
      }),
      opts,
    );

    expect(res.solved).toBe(3);
    expect(res.attempted).toBe(4);
    expect(res.byBand).toEqual({ 1: 1, 2: 0, 3: 0, 4: 1, 5: 1 });
    expect(res.byPlatform).toEqual({ leetcode: 2, programmers: 1 });
    expect(res.score).toBe(1 + 6 + 5);
    expect(res.temperature?.avg).toBeCloseTo((10 + 90 + 70) / 3);
  });

  it('KST 자정 경계: 15:00Z 이후 풀이는 다음 날로 집계', () => {
    const res = computeMyStats(
      input({
        solved: [
          solved('a', '2026-12-06T14:59:00Z'),
          solved('b', '2026-12-06T15:00:00Z'),
        ],
      }),
      opts,
    );

    expect(res.daily).toEqual([
      { date: '2026-12-06', count: 1 },
      { date: '2026-12-07', count: 1 },
    ]);
    expect(res.streak).toBe(2);
    expect(res.activeDays).toBe(2);
  });

  it('daily 는 기간 밖을 빼고 0인 날 없이 오름차순, monthly 는 최근 6개월 0 포함', () => {
    const res = computeMyStats(
      input({
        solved: [
          solved('a', '2026-12-05T00:00:00Z'),
          solved('b', '2026-11-20T00:00:00Z'),
          solved('c', '2026-11-30T00:00:00Z'),
          solved('d', '2026-10-01T00:00:00Z'),
        ],
      }),
      // 2주: 11/24 ~ 12/07
      opts,
    );

    expect(res.daily).toEqual([
      { date: '2026-11-30', count: 1 },
      { date: '2026-12-05', count: 1 },
    ]);
    expect(res.monthly).toEqual([
      { month: '2026-07', count: 0 },
      { month: '2026-08', count: 0 },
      { month: '2026-09', count: 0 },
      { month: '2026-10', count: 1 },
      { month: '2026-11', count: 2 },
      { month: '2026-12', count: 1 },
    ]);
    expect(res.weeklySolved).toBe(1);
  });

  it('recent 는 처음 푼 지 가장 최근 10개만 쓰고 recentN 은 10 이하', () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      solved(`p${i}`, `2026-11-${String(i + 1).padStart(2, '0')}T00:00:00Z`, {
        temperature: i < 2 ? 0 : 100,
      }),
    );
    const res = computeMyStats(input({ solved: many }), opts);

    expect(res.temperature?.recentN).toBe(10);
    expect(res.temperature?.recent).toBe(100);
    expect(res.temperature?.avg).toBeCloseTo((10 * 100) / 12);

    const few = computeMyStats(input({ solved: many.slice(0, 3) }), opts);
    expect(few.temperature?.recentN).toBe(3);
  });

  it('주제: 푼 수, 못 푼 수, 그 태그 문제의 마지막 통과 시각 중 최신', () => {
    const res = computeMyStats(
      input({
        solved: [
          solved('a', '2026-12-01T00:00:00Z', {
            tagSlugs: ['dp'],
            lastSolvedAt: new Date('2026-12-02T00:00:00Z'),
          }),
          solved('b', '2026-12-03T00:00:00Z', {
            tagSlugs: ['dp', 'graph'],
            lastSolvedAt: new Date('2026-12-04T00:00:00Z'),
          }),
        ],
      }),
      opts,
    );

    expect(res.topics[0]).toMatchObject({
      tag: { slug: 'dp' },
      solved: 2,
      unsolved: 2,
      lastSolvedAt: expect.objectContaining({
        utc: new Date('2026-12-04T00:00:00Z').getTime(),
      }),
    });
    expect(res.topics[1]).toMatchObject({ solved: 1, unsolved: 1 });
  });

  it('monthly 는 푼 문제가 없어도 최근 6개월을 0 으로, 6개월보다 오래된 달은 뺀다', () => {
    const empty = computeMyStats(input(), opts);
    expect(empty.monthly.map((m) => m.month)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(empty.monthly.every((m) => m.count === 0)).toBe(true);

    const old = computeMyStats(
      input({ solved: [solved('a', '2026-06-30T00:00:00Z')] }),
      opts,
    );
    expect(old.monthly.every((m) => m.count === 0)).toBe(true);
  });

  it('monthly 는 연도 경계를 넘는다 (KST 기준 달)', () => {
    const res = computeMyStats(
      input({
        // KST 2026-01-01 00:30 → 1월
        solved: [solved('a', '2025-12-31T15:30:00Z')],
      }),
      { ...opts, today: '2026-02-10' },
    );
    expect(res.monthly).toEqual([
      { month: '2025-09', count: 0 },
      { month: '2025-10', count: 0 },
      { month: '2025-11', count: 0 },
      { month: '2025-12', count: 0 },
      { month: '2026-01', count: 1 },
      { month: '2026-02', count: 0 },
    ]);
  });
});
