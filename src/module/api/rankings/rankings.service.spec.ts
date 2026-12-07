import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { RankingsService } from './rankings.service.js';
import { RankingListQuery } from './dto/ranking.query.js';

const at = '2026-01-01T00:00:00Z';
const g = (userId: string, problemId: string) => ({
  userId,
  problemId,
  _min: { createdAt: new Date(at) },
});

function setup() {
  const prisma = {
    attempt: {
      groupBy: vi
        .fn()
        .mockResolvedValue([
          g('u1', 'p1'),
          g('u1', 'p2'),
          g('u2', 'p1'),
          g('u3', 'p3'),
        ]),
    },
    problem: {
      findMany: vi.fn().mockResolvedValue([
        { id: 'p1', platform: 'leetcode', temperature: 50 },
        { id: 'p2', platform: 'leetcode', temperature: 50 },
        { id: 'p3', platform: 'leetcode', temperature: 10 },
      ]),
    },
    user: {
      findMany: vi
        .fn()
        .mockImplementation(({ where }) =>
          Promise.resolve(
            where.id.in.map((id: string) => ({ id, name: id, picture: null })),
          ),
        ),
    },
  };
  return {
    prisma,
    service: new RankingsService(prisma as unknown as PrismaService),
  };
}

describe('RankingsService', () => {
  it('list: 페이지로 자르고 그 페이지 사용자만 조회한다', async () => {
    const { prisma, service } = setup();
    const query = Object.assign(new RankingListQuery(), { page: 2, size: 2 });
    const result = await service.list(query);
    expect(result.items.map((i) => i.user.id)).toEqual(['u3']);
    expect(result.items[0].rank).toBe(3);
    expect(result.pagination.total).toBe(3);
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['u3'] } },
      select: { id: true, name: true, picture: true },
    });
    expect(JSON.stringify(result.items)).not.toContain('email');
    expect(prisma.attempt.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { result: 'solved' },
        _min: { createdAt: true },
      }),
    );
  });

  it('me: 랭킹에 있으면 rank 와 rankedUsers', async () => {
    const { service } = setup();
    const res = await service.me({ id: 'u2', name: 'n', picture: null }, 'all');
    expect(res.item?.rank).toBe(2);
    expect(res.rankedUsers).toBe(3);
  });

  it('me: 없으면 item null', async () => {
    const { service } = setup();
    const res = await service.me({ id: 'zz', name: 'n', picture: null }, 'all');
    expect(res).toEqual({ item: null, rankedUsers: 3 });
  });
});
