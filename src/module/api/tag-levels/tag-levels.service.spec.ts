import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { ALL_TAG_ID } from '@/lib/problem/tag-level.js';
import { TagLevelsService } from './tag-levels.service.js';

const now = new Date('2026-12-08T03:00:00Z');
const day = (d: string) => new Date(`${d}T00:00:00Z`);

/** 온도 60 문제 하나를 오늘 푼 상태 */
const row = (tagId: string, over: Record<string, unknown> = {}) => ({
  userId: 'u1',
  tagId,
  sum: 60,
  weight: 1,
  solvedCount: 1,
  day: day('2026-12-08'),
  lastSolvedAt: now,
  ...over,
});

function setup() {
  const prisma = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $transaction: vi.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
    userTagLevel: {
      // 기본: ALL 행이 있는(초기화된) 사용자
      findUnique: vi.fn().mockResolvedValue({ tagId: ALL_TAG_ID } as unknown),
      findMany: vi.fn().mockResolvedValue([] as unknown[]),
      upsert: vi.fn().mockResolvedValue(undefined),
      deleteMany: vi.fn().mockResolvedValue(undefined),
      createMany: vi.fn().mockResolvedValue(undefined),
    },
    attempt: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([] as unknown[]),
    },
    tag: {
      findMany: vi.fn(({ where }: { where?: { id?: { in: string[] } } }) =>
        Promise.resolve(
          // t-deleted 는 지워진 태그
          where?.id
            ? where.id.in
                .filter((id) => id !== 't-deleted')
                .map((id) => ({ id }))
            : [
                { id: 't1', slug: 'dp', name: 'DP' },
                { id: 't2', slug: 'greedy', name: '그리디' },
              ],
        ),
      ),
    },
    userOnboarding: {
      findUnique: vi.fn().mockResolvedValue({ temperature: 30 } as unknown),
    },
  };
  const service = new TagLevelsService(prisma as unknown as PrismaService);
  return { prisma, service, tx: prisma as never };
}

const upserted = (prisma: ReturnType<typeof setup>['prisma']) =>
  Object.fromEntries(
    prisma.userTagLevel.upsert.mock.calls.map(([arg]) => [
      arg.where.userId_tagId.tagId,
      arg.update,
    ]),
  );

describe('TagLevelsService.onSolved', () => {
  const solve = {
    temperature: 60,
    tagIds: ['t1', 't-deleted'],
    createdAt: now,
  };

  it('태그와 ALL 을 함께 갱신하고, 지워진 태그는 저장하지 않는다', async () => {
    const { prisma, service, tx } = setup();
    prisma.userTagLevel.findMany.mockResolvedValueOnce([
      row('t1'),
      row(ALL_TAG_ID),
    ]);

    await service.onSolved(tx, 'u1', solve, null);

    const rows = upserted(prisma);
    expect(Object.keys(rows).sort()).toEqual([ALL_TAG_ID, 't1']);
    expect(rows.t1).toMatchObject({ sum: 120, weight: 2, solvedCount: 2 });
    expect(rows[ALL_TAG_ID]).toMatchObject({ solvedCount: 2 });
    expect(prisma.userTagLevel.createMany).not.toHaveBeenCalled();
  });

  it('같은 문제를 다시 풀면 ALL 의 문제 수는 그대로', async () => {
    const { prisma, service, tx } = setup();
    prisma.userTagLevel.findMany.mockResolvedValueOnce([
      row('t1'),
      row(ALL_TAG_ID),
    ]);
    const previous = {
      temperature: 60,
      tagIds: ['t1'],
      createdAt: day('2026-12-08'),
    };

    await service.onSolved(tx, 'u1', { ...solve, tagIds: ['t1'] }, previous);

    expect(upserted(prisma)[ALL_TAG_ID]).toMatchObject({ solvedCount: 1 });
  });

  it('ALL 행이 없으면(이 기능 전 사용자) 전체 통과 기록으로 만든다', async () => {
    const { prisma, service, tx } = setup();
    prisma.userTagLevel.findUnique.mockResolvedValueOnce(null);
    prisma.attempt.findMany.mockResolvedValueOnce([
      {
        problemId: 'p0',
        temperature: 20,
        tagIds: ['t2'],
        createdAt: day('2026-12-01'),
      },
      { problemId: 'p1', ...solve },
    ]);

    await service.onSolved(tx, 'u1', solve, null);

    expect(prisma.userTagLevel.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    const data = prisma.userTagLevel.createMany.mock.calls[0][0].data;
    expect(
      Object.fromEntries(data.map((d: any) => [d.tagId, d.solvedCount])),
    ).toEqual({ [ALL_TAG_ID]: 2, t1: 1, t2: 1 });
    expect(prisma.userTagLevel.upsert).not.toHaveBeenCalled();
  });
});

describe('TagLevelsService.list', () => {
  it('모든 태그를 주고(ALL 은 빼고), 기록 없는 태그는 온보딩 레벨과 lastSolvedAt null', async () => {
    const { prisma, service } = setup();
    prisma.userTagLevel.findMany.mockResolvedValueOnce([
      row('t1'),
      row(ALL_TAG_ID),
    ]);

    const result = await service.list('u1', undefined, now);

    expect(result).toEqual([
      {
        slug: 'dp',
        name: 'DP',
        level: 35, // 온보딩 30, 온도 60 하나
        lastSolvedAt: expect.objectContaining({ utc: now.getTime() }),
      },
      { slug: 'greedy', name: '그리디', level: 30, lastSolvedAt: null },
    ]);
  });

  it('slug 를 주면 그 태그만 조회한다', async () => {
    const { prisma, service } = setup();
    await service.list('u1', ['dp'], now);
    expect(prisma.tag.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: { in: ['dp'] } } }),
    );
  });

  it('ALL 행이 없는데 통과 기록이 있으면 잠근 뒤 전체 기록으로 만든다', async () => {
    const { prisma, service } = setup();
    prisma.attempt.findFirst.mockResolvedValueOnce({ id: 'a1' });
    prisma.attempt.findMany.mockResolvedValueOnce([
      { problemId: 'p1', temperature: 60, tagIds: ['t1'], createdAt: now },
    ]);
    // 처음 조회(태그 행만) → 잠근 뒤 다시 조회(태그 행만) → 만든 뒤 조회
    prisma.userTagLevel.findMany
      .mockResolvedValueOnce([row('t1')])
      .mockResolvedValueOnce([row('t1')])
      .mockResolvedValueOnce([row('t1'), row(ALL_TAG_ID)]);

    const result = await service.list('u1', undefined, now);

    expect(prisma.$executeRaw).toHaveBeenCalledOnce();
    expect(prisma.userTagLevel.createMany).toHaveBeenCalledOnce();
    expect(result[0].level).toBe(35);
  });

  it('통과 기록이 없으면 만들지 않는다', async () => {
    const { prisma, service } = setup();
    await service.list('u1', undefined, now);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('TagLevelsService.overall', () => {
  it('ALL 행으로 전체 숙련도와 온보딩 비중을 준다', async () => {
    const { prisma, service } = setup();
    prisma.userTagLevel.findMany.mockResolvedValueOnce([
      row('t1'),
      row(ALL_TAG_ID, { sum: 180, weight: 3, solvedCount: 3 }),
    ]);
    expect(await service.overall('u1', now)).toEqual({
      value: 43.5,
      onboarding: 30,
      onboardingWeight: 0.4,
    });
  });

  it('기록도 온보딩도 없으면 기본 레벨, onboarding null, 비중 1', async () => {
    const { prisma, service } = setup();
    prisma.userOnboarding.findUnique.mockResolvedValueOnce(null);
    expect(await service.overall('u1', now)).toEqual({
      value: 30,
      onboarding: null,
      onboardingWeight: 1,
    });
  });
});
