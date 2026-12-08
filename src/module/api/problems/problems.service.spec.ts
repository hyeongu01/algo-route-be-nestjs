import { ForbiddenException, NotFoundException } from '@nestjs/common';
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
      aiAnalysis: null,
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

  it('temperatureMin, temperatureMax 는 경계를 포함한다', async () => {
    const { conditionsOf } = setupList();

    expect(
      await conditionsOf({ temperatureMin: 2, temperatureMax: 3 }),
    ).toEqual([{ temperature: { gte: 2, lte: 3 } }]);
  });

  it('temperatureMax 만 주면 그 이하', async () => {
    const { conditionsOf } = setupList();

    expect(await conditionsOf({ temperatureMax: 3 })).toEqual([
      { temperature: { gte: undefined, lte: 3 } },
    ]);
  });

  it('exclude 로 문제 하나를 뺀다', async () => {
    const { conditionsOf } = setupList();

    expect(await conditionsOf({ exclude: 'p1' })).toEqual([
      { id: { not: 'p1' } },
    ]);
  });

  it('워밍업 추천: 태그가 하나라도 겹치고 덜 뜨거운, 자기 자신 제외', async () => {
    const { conditionsOf } = setupList();

    expect(
      await conditionsOf({
        tags: ['dp'],
        tagsMatch: 'any',
        temperatureMax: 3,
        exclude: 'p1',
      }),
    ).toEqual([
      { tags: { some: { tag: { slug: { in: ['dp'] } } } } },
      { temperature: { gte: undefined, lte: 3 } },
      { id: { not: 'p1' } },
    ]);
  });

  it('필터가 없으면 조건도 없다', async () => {
    const { conditionsOf } = setupList();

    expect(await conditionsOf({})).toEqual([]);
  });
});

describe('ProblemsService.voteTemperature', () => {
  function setupVote({
    problem = { id: 'p1' } as { id: string } | null,
    attempted = true,
  } = {}) {
    const prisma = {
      problem: { findUnique: vi.fn().mockResolvedValue(problem) },
      attempt: {
        findFirst: vi.fn().mockResolvedValue(attempted ? { id: 'a1' } : null),
      },
      temperatureVote: {
        upsert: vi.fn(({ update }: { update: { vote: string } }) =>
          Promise.resolve({ vote: update.vote }),
        ),
      },
    };
    const service = new ProblemsService(prisma as unknown as PrismaService);
    return { service, prisma };
  }

  it('기록이 있으면 저장하고, 같은 사용자·문제는 덮어쓴다 (upsert)', async () => {
    const { service, prisma } = setupVote();

    await expect(
      service.voteTemperature('leetcode', 'two-sum', 'u1', 'harder'),
    ).resolves.toEqual({ vote: 'harder' });
    expect(prisma.attempt.findFirst).toHaveBeenCalledWith({
      where: { userId: 'u1', problemId: 'p1' },
      select: { id: true },
    });
    expect(prisma.temperatureVote.upsert).toHaveBeenCalledWith({
      where: { userId_problemId: { userId: 'u1', problemId: 'p1' } },
      create: { userId: 'u1', problemId: 'p1', vote: 'harder' },
      update: { vote: 'harder' },
      select: { vote: true },
    });
  });

  it('풀이 기록이 없으면 403 no_attempts 이고 저장하지 않는다', async () => {
    const { service, prisma } = setupVote({ attempted: false });

    const error = await service
      .voteTemperature('leetcode', 'two-sum', 'u1', 'fit')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).getResponse()).toMatchObject({
      errorCode: 'no_attempts',
    });
    expect(prisma.temperatureVote.upsert).not.toHaveBeenCalled();
  });

  it('없는 문제면 404', async () => {
    const { service } = setupVote({ problem: null });

    await expect(
      service.voteTemperature('leetcode', 'nope', 'u1', 'fit'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ProblemsService.list 내 투표', () => {
  it('로그인했으면 내 투표만 불러와 my.myVote 로 내보낸다', async () => {
    const row = {
      id: 'p1',
      platform: 'leetcode',
      externalId: 'two-sum',
      title: 'Two Sum',
      url: 'https://leetcode.com/problems/two-sum/',
      temperature: 1,
      summary: null,
      constraints: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      tags: [],
      attempts: [{ result: 'solved', createdAt: new Date() }],
      temperatureVotes: [{ vote: 'easier' }],
    };
    const prisma = {
      problem: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([row]),
      },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    const service = new ProblemsService(prisma as unknown as PrismaService);

    const page = await service.list(new ProblemListQuery(), 'u1');

    expect(page.items[0].my?.myVote).toBe('easier');
    expect(prisma.problem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          temperatureVotes: { where: { userId: 'u1' }, select: { vote: true } },
        }),
      }),
    );
  });
});

describe('ProblemsService.detail 내 기록', () => {
  it('로그인했으면 내 기록을 AI 분석과 함께 조회한다', async () => {
    const { service, prisma } = setup();
    prisma.problem.findUnique.mockResolvedValueOnce({
      id: 'p1',
      platform: 'leetcode',
      externalId: 'two-sum',
      title: 'Two Sum',
      url: 'https://leetcode.com/problems/two-sum',
      temperature: 10,
      summary: null,
      constraints: null,
      tags: [],
      temperatureVotes: [],
      attempts: [
        {
          id: 'a1',
          result: 'solved',
          language: 'python',
          code: 'pass',
          memo: '',
          seconds: null,
          blocker: null,
          createdAt,
          aiAnalysis: {
            attemptId: 'a1',
            summary: '요약',
            timeComplexity: 'O(n)',
            suggestions: [],
            createdAt,
          },
        },
      ],
    });
    const detail = await service.detail('leetcode', 'two-sum', 'u1');
    expect(prisma.problem.findUnique.mock.calls[0][0]).toMatchObject({
      include: {
        attempts: { where: { userId: 'u1' }, include: { aiAnalysis: true } },
      },
    });
    expect(detail.my?.attempts[0].aiAnalysis?.summary).toBe('요약');
  });
});
