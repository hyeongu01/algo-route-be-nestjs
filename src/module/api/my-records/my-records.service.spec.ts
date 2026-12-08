import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { TagLevelsService } from '@/module/api/tag-levels/tag-levels.service.js';
import { MyRecordsService } from './my-records.service.js';
import { MyProblemsQuery } from './dto/my-problems.query.js';
import { MyStatsQuery } from './dto/my-stats.query.js';

const d = (s: string) => new Date(s);

interface Group {
  problemId: string;
  count?: number;
  min: string;
  max: string;
}
const group = ({ problemId, count, min, max }: Group) => ({
  problemId,
  _count: { _all: count ?? 1 },
  _min: { createdAt: d(min) },
  _max: { createdAt: d(max) },
});

const problem = (id: string, temperature = 50, vote?: string) => ({
  id,
  platform: 'leetcode',
  externalId: `e-${id}`,
  title: `T-${id}`,
  url: `u-${id}`,
  temperature,
  summary: null,
  constraints: null,
  tags: [],
  temperatureVotes: vote ? [{ vote }] : [],
});

const attemptRow = (
  id: string,
  problemId: string,
  result: 'solved' | 'failed',
  createdAt: string,
) => ({ id, problemId, result, createdAt: d(createdAt) });

const full = (row: ReturnType<typeof attemptRow>) => ({
  ...row,
  userId: 'u1',
  language: 'python',
  code: `code-${row.id}`,
  memo: '',
  seconds: null,
  blocker: null,
  // a1 만 분석해 둔 기록
  aiAnalysis:
    row.id === 'a1'
      ? {
          attemptId: 'a1',
          summary: '요약',
          timeComplexity: 'O(n)',
          suggestions: [],
          createdAt: new Date('2026-12-05T00:00:00Z'),
        }
      : null,
});

/**
 * p1: 통과(12/01) 후 실패(12/03), p2: 통과 12/02, p3: 실패만 12/04
 * 마지막 시도: p3(12/04) > p1(12/03) > p2(12/02)
 */
const ATTEMPTS = [
  attemptRow('a4', 'p3', 'failed', '2026-12-04T00:00:00Z'),
  attemptRow('a3', 'p1', 'failed', '2026-12-03T00:00:00Z'),
  attemptRow('a2', 'p2', 'solved', '2026-12-02T00:00:00Z'),
  attemptRow('a1', 'p1', 'solved', '2026-12-01T00:00:00Z'),
];

function setup() {
  const attemptGroupBy = vi
    .fn()
    .mockResolvedValueOnce([
      group({
        problemId: 'p1',
        count: 2,
        min: '2026-12-01T00:00:00Z',
        max: '2026-12-03T00:00:00Z',
      }),
      group({
        problemId: 'p2',
        min: '2026-12-02T00:00:00Z',
        max: '2026-12-02T00:00:00Z',
      }),
      group({
        problemId: 'p3',
        min: '2026-12-04T00:00:00Z',
        max: '2026-12-04T00:00:00Z',
      }),
    ])
    .mockResolvedValueOnce([
      group({
        problemId: 'p1',
        min: '2026-12-01T00:00:00Z',
        max: '2026-12-01T00:00:00Z',
      }),
      group({
        problemId: 'p2',
        min: '2026-12-02T00:00:00Z',
        max: '2026-12-02T00:00:00Z',
      }),
    ]);
  const attemptFindMany = vi.fn(
    ({ where, select }: { where: Record<string, any>; select?: unknown }) => {
      if (select) {
        const ids: string[] = where.problemId.in;
        return Promise.resolve(
          ATTEMPTS.filter((a) => ids.includes(a.problemId)),
        );
      }
      const ids: string[] = where.id.in;
      return Promise.resolve(
        ATTEMPTS.filter((a) => ids.includes(a.id)).map(full),
      );
    },
  );
  const problemFindMany = vi.fn(
    (_args: { where: { id: { in: string[] } }; include?: any }) =>
      Promise.resolve(
        _args.where.id.in.map((id) =>
          problem(id, 50, id === 'p1' ? 'harder' : undefined),
        ),
      ),
  );
  const prisma = {
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    attempt: { groupBy: attemptGroupBy, findMany: attemptFindMany },
    problem: { findMany: problemFindMany, count: vi.fn() },
    tag: { findMany: vi.fn() },
    attemptDraft: {
      findMany: vi.fn().mockResolvedValue([] as unknown[]),
      count: vi.fn().mockResolvedValue(0),
    },
  };
  const tagLevels = {
    overall: vi.fn().mockResolvedValue({
      value: 43.5,
      onboarding: 30,
      onboardingWeight: 0.4,
    }),
  };
  const service = new MyRecordsService(
    prisma as unknown as PrismaService,
    tagLevels as unknown as TagLevelsService,
  );
  return { service, prisma, tagLevels };
}

const query = (over: Partial<MyProblemsQuery> = {}): MyProblemsQuery =>
  Object.assign(new MyProblemsQuery(), over);

const ids = (res: { items: { id: string }[] }) => res.items.map((i) => i.id);

const draftRow = (problemId: string, updatedAt: string) => ({
  id: `d-${problemId}`,
  userId: 'u1',
  problemId,
  language: null,
  code: '',
  memo: '',
  seconds: 0,
  createdAt: d(updatedAt),
  updatedAt: d(updatedAt),
});

describe('MyRecordsService.listProblems 진행 중 풀이', () => {
  /** p1(통과) 과 p3(실패만) 에 진행 중 풀이, p4 는 진행 중 풀이만 (12/05) */
  function setupWithDrafts() {
    const ctx = setup();
    ctx.prisma.attemptDraft.findMany.mockResolvedValue([
      draftRow('p1', '2026-12-01T12:00:00Z'),
      draftRow('p3', '2026-12-02T00:00:00Z'),
      draftRow('p4', '2026-12-05T00:00:00Z'),
    ]);
    return ctx;
  }

  it('진행 중 풀이만 있는 문제도 나오고, 최근 활동 순으로 정렬한다', async () => {
    const res = await setupWithDrafts().service.listProblems('u1', query());
    expect(ids(res)).toEqual(['p4', 'p3', 'p1', 'p2']);
    const p4 = res.items[0];
    expect(p4.my.status).toBe('in_progress');
    expect(p4.record).toMatchObject({
      firstAttemptedAt: null,
      firstSolvedAt: null,
      lastAttempt: null,
      currentAttempt: expect.objectContaining({ id: 'd-p4' }),
    });
  });

  it('상태: 통과했으면 진행 중이어도 solved, 실패만 있고 진행 중이면 in_progress', async () => {
    const res = await setupWithDrafts().service.listProblems('u1', query());
    const byId = Object.fromEntries(res.items.map((i) => [i.id, i]));
    expect(byId.p1.my.status).toBe('solved');
    expect(byId.p1.record.currentAttempt?.id).toBe('d-p1');
    expect(byId.p3.my.status).toBe('in_progress');
    expect(byId.p2.record.currentAttempt).toBeNull();
  });

  it('status 필터는 같은 우선순위로 거른다', async () => {
    const statusIds = async (status: 'solved' | 'in_progress' | 'failed') =>
      ids(
        await setupWithDrafts().service.listProblems('u1', query({ status })),
      );
    expect(await statusIds('solved')).toEqual(['p1', 'p2']);
    expect(await statusIds('in_progress')).toEqual(['p4', 'p3']);
    expect(await statusIds('failed')).toEqual([]);
  });
});

describe('MyRecordsService.listProblems', () => {
  it('기본 정렬은 마지막 시도 최신순, total 은 시도한 문제 수', async () => {
    const { service } = setup();
    const res = await service.listProblems('u1', query());
    expect(ids(res)).toEqual(['p3', 'p1', 'p2']);
    expect(res.pagination.total).toBe(3);
  });

  it('status=solved 는 통과한 문제만, failed 는 통과 없는 문제만', async () => {
    const solved = await setup().service.listProblems(
      'u1',
      query({ status: 'solved' }),
    );
    expect(ids(solved)).toEqual(['p1', 'p2']);
    expect(solved.pagination.total).toBe(2);

    const failed = await setup().service.listProblems(
      'u1',
      query({ status: 'failed' }),
    );
    expect(ids(failed)).toEqual(['p3']);
    expect(failed.pagination.total).toBe(1);
  });

  it('sort=firstSolvedAt 은 첫 통과 최신순, 못 푼 문제는 뒤로', async () => {
    const res = await setup().service.listProblems(
      'u1',
      query({ sort: 'firstSolvedAt' }),
    );
    expect(ids(res)).toEqual(['p2', 'p1', 'p3']);
  });

  it('page=2,size=1 은 두 번째만', async () => {
    const res = await setup().service.listProblems(
      'u1',
      query({ page: 2, size: 1 }),
    );
    expect(ids(res)).toEqual(['p1']);
    expect(res.pagination).toMatchObject({ total: 3, totalPages: 3 });
  });

  it('대표 기록은 통과 중 최신(뒤에 실패가 있어도), 통과가 없으면 최신', async () => {
    const res = await setup().service.listProblems('u1', query());
    const byId = Object.fromEntries(res.items.map((i) => [i.id, i]));
    expect(byId.p1.record.lastAttempt?.id).toBe('a1');
    expect(byId.p3.record.lastAttempt?.id).toBe('a4');
    expect(byId.p1.record.lastAttempt?.code).toBe('code-a1');
  });

  it('대표 기록에 AI 분석을 담는다 (없으면 null)', async () => {
    const { service, prisma } = setup();
    const res = await service.listProblems('u1', query());
    const byId = Object.fromEntries(res.items.map((i) => [i.id, i]));
    expect(byId.p1.record.lastAttempt?.aiAnalysis?.summary).toBe('요약');
    expect(byId.p3.record.lastAttempt?.aiAnalysis).toBeNull();
    const fullQuery = prisma.attempt.findMany.mock.calls.find(
      ([arg]) => !arg.select,
    )!;
    expect(fullQuery[0]).toMatchObject({ include: { aiAnalysis: true } });
  });

  it('my 와 record 집계', async () => {
    const res = await setup().service.listProblems('u1', query());
    const p1 = res.items.find((i) => i.id === 'p1')!;
    expect(p1.my).toMatchObject({
      status: 'solved',
      attemptCount: 2,
      myVote: 'harder',
    });
    expect(p1.my.lastAttemptedAt?.utc).toBe(
      d('2026-12-03T00:00:00Z').getTime(),
    );
    expect(p1.record.firstAttemptedAt?.utc).toBe(
      d('2026-12-01T00:00:00Z').getTime(),
    );
    expect(p1.record.firstSolvedAt?.utc).toBe(
      d('2026-12-01T00:00:00Z').getTime(),
    );
    const p3 = res.items.find((i) => i.id === 'p3')!;
    expect(p3.my.status).toBe('failed');
    expect(p3.record.firstSolvedAt).toBeNull();
    expect(p3.record.lastSolvedAt).toBeNull();
  });

  it('조회마다 userId 로 거른다', async () => {
    const { service, prisma } = setup();
    await service.listProblems('u1', query());
    for (const [arg] of prisma.attempt.groupBy.mock.calls) {
      expect(arg.where.userId).toBe('u1');
    }
    expect(prisma.attempt.findMany.mock.calls[0][0].where.userId).toBe('u1');
    expect(
      prisma.problem.findMany.mock.calls[0][0].include.temperatureVotes.where,
    ).toEqual({
      userId: 'u1',
    });
  });

  it('결과가 없으면 문제를 조회하지 않는다', async () => {
    const { service, prisma } = setup();
    const res = await service.listProblems('u1', query({ page: 5 }));
    expect(res.items).toEqual([]);
    expect(res.pagination.total).toBe(3);
    expect(prisma.problem.findMany).not.toHaveBeenCalled();
  });
});

describe('MyRecordsService.stats', () => {
  function statsSetup(solvedGroups: ReturnType<typeof group>[]) {
    const { prisma, service, tagLevels } = setup();
    prisma.attempt.groupBy = vi.fn().mockResolvedValue(solvedGroups);
    prisma.problem.count = vi
      .fn()
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(30);
    prisma.tag.findMany = vi
      .fn()
      .mockResolvedValue([{ slug: 'dp', name: 'DP', _count: { problems: 4 } }]);
    prisma.problem.findMany = vi.fn().mockResolvedValue([
      {
        id: 'p1',
        platform: 'programmers',
        temperature: 90,
        tags: [{ tag: { slug: 'dp' } }],
      },
    ]);
    return { prisma, service, tagLevels };
  }

  it('now 의 KST 날짜가 today, prisma 결과를 계산 입력으로 바꾼다', async () => {
    const { service, prisma } = statsSetup([
      group({
        problemId: 'p1',
        min: '2026-12-06T15:30:00Z',
        max: '2026-12-06T16:00:00Z',
      }),
    ]);

    const res = await service.stats(
      'u1',
      new MyStatsQuery(),
      d('2026-12-06T16:00:00Z'),
    );

    expect(res).toMatchObject({
      today: '2026-12-07',
      solved: 1,
      attempted: 5,
      totalProblems: 30,
      score: 6,
      streak: 1,
      byPlatform: { leetcode: 0, programmers: 1 },
    });
    expect(res.topics).toEqual([
      expect.objectContaining({
        tag: { slug: 'dp', name: 'DP' },
        solved: 1,
        unsolved: 3,
      }),
    ]);
    expect(prisma.attempt.groupBy.mock.calls[0][0].where).toEqual({
      userId: 'u1',
      result: 'solved',
    });
    expect(prisma.problem.count.mock.calls[0][0]).toEqual({
      where: { attempts: { some: { userId: 'u1' } } },
    });
  });

  it('inProgress 는 통과 없이 진행 중 풀이가 있는 문제 수', async () => {
    const { service, prisma } = statsSetup([]);
    prisma.attemptDraft.count.mockResolvedValueOnce(2);
    const res = await service.stats(
      'u1',
      new MyStatsQuery(),
      d('2026-12-07T00:00:00Z'),
    );
    expect(res.inProgress).toBe(2);
    expect(prisma.attemptDraft.count).toHaveBeenCalledWith({
      where: {
        userId: 'u1',
        problem: { attempts: { none: { userId: 'u1', result: 'solved' } } },
      },
    });
  });

  it('전체 숙련도를 level 로 담는다 (같은 기준 시각)', async () => {
    const { service, tagLevels } = statsSetup([]);
    const now = d('2026-12-07T00:00:00Z');
    const res = await service.stats('u1', new MyStatsQuery(), now);
    expect(tagLevels.overall).toHaveBeenCalledWith('u1', now);
    expect(res.level).toEqual({
      value: 43.5,
      onboarding: 30,
      onboardingWeight: 0.4,
    });
  });

  it('푼 문제가 없으면 문제를 조회하지 않는다', async () => {
    const { service, prisma } = statsSetup([]);
    const res = await service.stats(
      'u1',
      new MyStatsQuery(),
      d('2026-12-07T00:00:00Z'),
    );
    expect(res.solved).toBe(0);
    expect(prisma.problem.findMany).not.toHaveBeenCalled();
  });
});
