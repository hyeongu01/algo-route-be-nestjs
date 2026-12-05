import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@/lib/prisma/generated/client.js';
import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { CmsProblemsService } from './cms-problems.service.js';
import type { CreateProblemBody } from './dto/problem.body.js';
import { CmsProblemListQuery } from './dto/cms-problem-list.query.js';

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError(code, {
    code,
    clientVersion: 'test',
  });

const row = {
  id: 'p1',
  platform: 'leetcode',
  externalId: 'two-sum',
  title: 'Two Sum',
  url: 'https://leetcode.com/problems/two-sum/',
  spice: 1,
  summary: null,
  constraints: null,
  meta: { questionId: 1, difficulty: 'easy', isPaidOnly: false },
  createdAt: new Date(),
  updatedAt: new Date(),
  tags: [],
  _count: { attempts: 0 },
};

const leetcodeBody = (
  over: Partial<CreateProblemBody> = {},
): CreateProblemBody => ({
  platform: 'leetcode',
  externalId: 'two-sum',
  title: 'Two Sum',
  spice: 1,
  leetcode: { questionId: 1, difficulty: 'easy', isPaidOnly: false },
  ...over,
});

function setup() {
  const tx = {
    tag: { findMany: vi.fn().mockResolvedValue([]) },
    problem: {
      create: vi.fn().mockResolvedValue(row),
      update: vi.fn().mockResolvedValue(row),
      findUnique: vi.fn().mockResolvedValue({ platform: 'leetcode' }),
    },
  };
  const prisma = {
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    problem: { delete: vi.fn() },
  };
  const service = new CmsProblemsService(prisma as unknown as PrismaService);
  return { service, tx, prisma };
}

const errorCode = (promise: Promise<unknown>) =>
  promise.then(
    () => 'resolved',
    (e: { response?: { errorCode?: string } }) => e.response?.errorCode,
  );

describe('CmsProblemsService.create', () => {
  it('원문 링크는 플랫폼 식별자로 만들고, 플랫폼 정보는 알려진 필드만 저장한다', async () => {
    const { service, tx } = setup();
    await service.create(
      leetcodeBody({
        leetcode: {
          questionId: 1,
          difficulty: 'easy',
          isPaidOnly: false,
          extra: 1,
        } as never,
      }),
    );
    const data = tx.problem.create.mock.calls[0][0].data;
    expect(data.url).toBe('https://leetcode.com/problems/two-sum/');
    expect(data.meta).toEqual({
      questionId: 1,
      difficulty: 'easy',
      isPaidOnly: false,
    });
  });

  it('programmers 링크', async () => {
    const { service, tx } = setup();
    await service.create({
      platform: 'programmers',
      externalId: '42576',
      title: '완주하지 못한 선수',
      spice: 1,
      programmers: { level: 1 },
    });
    expect(tx.problem.create.mock.calls[0][0].data.url).toBe(
      'https://school.programmers.co.kr/learn/courses/30/lessons/42576',
    );
  });

  it.each([
    [
      '플랫폼 식별자 형식이 틀림',
      leetcodeBody({ externalId: 'Two Sum' }),
      'invalid_external_id',
    ],
    [
      'programmers 번호가 숫자가 아님',
      {
        platform: 'programmers' as const,
        externalId: 'abc',
        title: 'x',
        spice: 1,
        programmers: { level: 1 },
      },
      'invalid_external_id',
    ],
    [
      '플랫폼 정보 없음',
      leetcodeBody({ leetcode: undefined }),
      'meta_required',
    ],
    [
      '다른 플랫폼 정보',
      leetcodeBody({ programmers: { level: 1 } }),
      'meta_platform_mismatch',
    ],
  ])('%s → 400', async (_, body, code) => {
    const { service, tx } = setup();
    await expect(errorCode(service.create(body))).resolves.toBe(code);
    expect(tx.problem.create).not.toHaveBeenCalled();
  });

  it('없는 태그 slug 는 400 unknown_tags', async () => {
    const { service, tx } = setup();
    tx.tag.findMany.mockResolvedValue([{ id: 't1', slug: 'array' }]);
    const error = await service
      .create(leetcodeBody({ tags: ['array', 'nope'] }))
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).message).toContain('nope');
  });

  it('같은 문제가 있으면 409 problem_exists', async () => {
    const { service, tx } = setup();
    tx.problem.create.mockRejectedValue(prismaError('P2002'));
    await expect(errorCode(service.create(leetcodeBody()))).resolves.toBe(
      'problem_exists',
    );
  });
});

describe('CmsProblemsService.update', () => {
  it('없는 문제는 404', async () => {
    const { service, tx } = setup();
    tx.problem.findUnique.mockResolvedValue(null);
    await expect(service.update('x', { title: 'a' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('tags 를 보내면 전체를 바꾸고, 안 보내면 건드리지 않는다', async () => {
    const { service, tx } = setup();
    tx.tag.findMany.mockResolvedValue([{ id: 't1', slug: 'array' }]);
    await service.update('p1', { tags: ['array'] });
    expect(tx.problem.update.mock.calls[0][0].data.tags).toEqual({
      deleteMany: {},
      create: [{ tagId: 't1' }],
    });

    await service.update('p1', { title: 'x' });
    expect(tx.problem.update.mock.calls[1][0].data).not.toHaveProperty('tags');
  });

  it('기존 문제의 플랫폼과 다른 정보는 400', async () => {
    const { service } = setup();
    await expect(
      errorCode(service.update('p1', { programmers: { level: 1 } })),
    ).resolves.toBe('meta_platform_mismatch');
  });
});

describe('CmsProblemsService.remove', () => {
  it('풀이 기록이 있으면(외래 키) 409 problem_has_attempts', async () => {
    const { service, prisma } = setup();
    prisma.problem.delete.mockRejectedValue(prismaError('P2003'));
    const error = await service.remove('p1').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      errorCode: 'problem_has_attempts',
    });
  });

  it('없는 문제는 404', async () => {
    const { service, prisma } = setup();
    prisma.problem.delete.mockRejectedValue(prismaError('P2025'));
    await expect(service.remove('x')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('CmsProblemsService.list 태그 필터', () => {
  it('사용자 목록과 같은 tags + tagsMatch 로 거른다', async () => {
    const prisma = {
      problem: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
      },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    const service = new CmsProblemsService(prisma as unknown as PrismaService);

    await service.list(
      Object.assign(new CmsProblemListQuery(), {
        tags: ['dp', 'greedy'],
        tagsMatch: 'any',
      }),
    );

    expect(prisma.problem.count).toHaveBeenCalledWith({
      where: {
        AND: [{ tags: { some: { tag: { slug: { in: ['dp', 'greedy'] } } } } }],
      },
    });
  });
});
