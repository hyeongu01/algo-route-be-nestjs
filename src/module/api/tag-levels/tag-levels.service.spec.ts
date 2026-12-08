import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { TagLevelsService } from './tag-levels.service.js';

const now = new Date('2026-12-08T03:00:00Z');
const day = (d: string) => new Date(`${d}T00:00:00Z`);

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
      findFirst: vi.fn().mockResolvedValue({ tagId: 't1' }),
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

describe('TagLevelsService.onSolved', () => {
  const solve = {
    temperature: 60,
    tagIds: ['t1', 't-deleted'],
    createdAt: now,
  };

  it('저장 상태가 있으면 바뀐 태그만 갱신하고, 지워진 태그는 저장하지 않는다', async () => {
    const { prisma, service, tx } = setup();
    prisma.userTagLevel.findMany.mockResolvedValueOnce([row('t1')]);

    await service.onSolved(tx, 'u1', solve, null);

    expect(prisma.userTagLevel.upsert).toHaveBeenCalledOnce();
    const arg = prisma.userTagLevel.upsert.mock.calls[0][0];
    expect(arg.where).toEqual({ userId_tagId: { userId: 'u1', tagId: 't1' } });
    expect(arg.update).toMatchObject({
      sum: 120,
      weight: 2,
      solvedCount: 2,
      day: day('2026-12-08'),
    });
    expect(prisma.userTagLevel.createMany).not.toHaveBeenCalled();
  });

  it('저장 상태가 하나도 없으면 전체 통과 기록으로 만든다', async () => {
    const { prisma, service, tx } = setup();
    prisma.userTagLevel.findFirst.mockResolvedValueOnce(null);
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

    expect(prisma.attempt.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', result: 'solved' } }),
    );
    expect(prisma.userTagLevel.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    const data = prisma.userTagLevel.createMany.mock.calls[0][0].data;
    expect(data.map((d: { tagId: string }) => d.tagId).sort()).toEqual([
      't1',
      't2',
    ]);
    expect(prisma.userTagLevel.upsert).not.toHaveBeenCalled();
  });
});

describe('TagLevelsService.list', () => {
  it('모든 태그를 주고, 기록 없는 태그는 온보딩 레벨과 lastSolvedAt null', async () => {
    const { prisma, service } = setup();
    prisma.userTagLevel.findMany.mockResolvedValueOnce([row('t1')]);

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

  it('온보딩을 하지 않았으면 기본 레벨', async () => {
    const { prisma, service } = setup();
    prisma.userOnboarding.findUnique.mockResolvedValueOnce(null);
    const result = await service.list('u1', undefined, now);
    expect(result.every((r) => r.level === 30)).toBe(true);
  });

  it('저장 상태가 없는데 통과 기록이 있으면 잠근 뒤 전체 기록으로 만든다', async () => {
    const { prisma, service } = setup();
    prisma.attempt.findFirst.mockResolvedValueOnce({ id: 'a1' });
    prisma.attempt.findMany.mockResolvedValueOnce([
      { problemId: 'p1', temperature: 60, tagIds: ['t1'], createdAt: now },
    ]);
    // 처음 조회(없음) → 잠근 뒤 다시 조회(없음) → 만든 뒤 조회
    prisma.userTagLevel.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([row('t1')]);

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
