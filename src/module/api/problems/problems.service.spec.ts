import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { ProblemsService } from './problems.service.js';
import type { CreateAttemptBody } from './dto/create-attempt.body.js';
import { ProblemListQuery } from './dto/problem-list.query.js';

const createdAt = new Date('2026-12-06T00:00:00Z');

function setup(problem: { id: string } | null = { id: 'p1' }) {
  const prisma = {
    problem: { findUnique: vi.fn().mockResolvedValue(problem) },
    attempt: {
      create: vi.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'a1', createdAt, ...data }),
      ),
    },
  };
  const service = new ProblemsService(prisma as unknown as PrismaService);
  return { service, prisma };
}

const body = (over: Partial<CreateAttemptBody> = {}): CreateAttemptBody => ({
  result: 'solved',
  language: 'python',
  code: 'print(1)',
  ...over,
});

describe('ProblemsService.createAttempt', () => {
  it('문제를 찾아 내 기록으로 저장하고 응답 형식으로 돌려준다', async () => {
    const { service, prisma } = setup();

    const res = await service.createAttempt(
      'leetcode',
      'two-sum',
      'u1',
      body({ memo: '해시', seconds: 300 }),
    );

    expect(prisma.problem.findUnique).toHaveBeenCalledWith({
      where: {
        platform_externalId: { platform: 'leetcode', externalId: 'two-sum' },
      },
      select: { id: true },
    });
    expect(prisma.attempt.create).toHaveBeenCalledWith({
      data: {
        userId: 'u1',
        problemId: 'p1',
        result: 'solved',
        language: 'python',
        code: 'print(1)',
        memo: '해시',
        seconds: 300,
        blocker: null,
      },
    });
    expect(res).toEqual({
      id: 'a1',
      result: 'solved',
      language: 'python',
      code: 'print(1)',
      memo: '해시',
      seconds: 300,
      blocker: null,
      createdAt: expect.objectContaining({ utc: createdAt.getTime() }),
    });
  });

  it('선택 필드를 보내지 않으면 memo 는 빈 문자열, seconds·blocker 는 null', async () => {
    const { service, prisma } = setup();

    await service.createAttempt('leetcode', 'two-sum', 'u1', body());

    expect(prisma.attempt.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ memo: '', seconds: null, blocker: null }),
    });
  });

  it('없는 문제면 404 이고 저장하지 않는다', async () => {
    const { service, prisma } = setup(null);

    await expect(
      service.createAttempt('leetcode', 'nope', 'u1', body()),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.attempt.create).not.toHaveBeenCalled();
  });
});

describe('ProblemsService.list 필터', () => {
  function setupList() {
    const prisma = {
      problem: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
      },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    const service = new ProblemsService(prisma as unknown as PrismaService);
    /** count 에 넘긴 where 의 AND 조건들 */
    const conditionsOf = async (query: Partial<ProblemListQuery>) => {
      await service.list(Object.assign(new ProblemListQuery(), query), null);
      return (
        prisma.problem.count.mock.calls[0][0] as {
          where: { AND: unknown[] };
        }
      ).where.AND;
    };
    return { conditionsOf };
  }

  it('tags 는 기본(all)이면 태그마다 조건을 건다', async () => {
    const { conditionsOf } = setupList();

    expect(await conditionsOf({ tags: ['dp', 'greedy'] })).toEqual([
      { tags: { some: { tag: { slug: 'dp' } } } },
      { tags: { some: { tag: { slug: 'greedy' } } } },
    ]);
  });

  it('tagsMatch=any 면 하나라도 가진 문제', async () => {
    const { conditionsOf } = setupList();

    expect(
      await conditionsOf({ tags: ['dp', 'greedy'], tagsMatch: 'any' }),
    ).toEqual([
      { tags: { some: { tag: { slug: { in: ['dp', 'greedy'] } } } } },
    ]);
  });

  it('spiceMin, spiceMax 는 경계를 포함한다', async () => {
    const { conditionsOf } = setupList();

    expect(await conditionsOf({ spiceMin: 2, spiceMax: 3 })).toEqual([
      { spice: { gte: 2, lte: 3 } },
    ]);
  });

  it('spiceMax 만 주면 그 이하', async () => {
    const { conditionsOf } = setupList();

    expect(await conditionsOf({ spiceMax: 3 })).toEqual([
      { spice: { gte: undefined, lte: 3 } },
    ]);
  });

  it('exclude 로 문제 하나를 뺀다', async () => {
    const { conditionsOf } = setupList();

    expect(await conditionsOf({ exclude: 'p1' })).toEqual([
      { id: { not: 'p1' } },
    ]);
  });

  it('워밍업 추천: 태그가 하나라도 겹치고 덜 매운, 자기 자신 제외', async () => {
    const { conditionsOf } = setupList();

    expect(
      await conditionsOf({
        tags: ['dp'],
        tagsMatch: 'any',
        spiceMax: 3,
        exclude: 'p1',
      }),
    ).toEqual([
      { tags: { some: { tag: { slug: { in: ['dp'] } } } } },
      { spice: { gte: undefined, lte: 3 } },
      { id: { not: 'p1' } },
    ]);
  });

  it('필터가 없으면 조건도 없다', async () => {
    const { conditionsOf } = setupList();

    expect(await conditionsOf({})).toEqual([]);
  });
});
