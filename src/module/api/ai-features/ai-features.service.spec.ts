import { NotFoundException } from '@nestjs/common';
import { AiQuotaExceededException } from '@/lib/ai-quota/ai-quota-exceeded.exception.js';
import type { AiQuotaService } from '@/lib/ai-quota/ai-quota.service.js';
import { Prisma, type User } from '@/lib/prisma/generated/client.js';
import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { ProblemWithTags } from '@/module/api/problems/problem.mapper.js';
import {
  AiFeaturesService,
  keepCandidatePicks,
} from './ai-features.service.js';

const user = { id: 'u1' } as User;
const at = (iso: string) => new Date(iso);

const problem = (id: string, temperature = 10): ProblemWithTags => ({
  id,
  platform: 'leetcode',
  externalId: `slug-${id}`,
  title: `문제 ${id}`,
  url: `https://leetcode.com/problems/slug-${id}`,
  temperature,
  summary: '요약',
  constraints: null,
  createdAt: at('2026-12-01T00:00:00Z'),
  updatedAt: at('2026-12-01T00:00:00Z'),
  tags: [{ tag: { id: 't1', slug: 'array', name: '배열' } }],
});

const analysisRow = {
  attemptId: 'a1',
  summary: '저장된 요약',
  timeComplexity: 'O(1)',
  suggestions: ['제안'],
  createdAt: at('2026-12-07T00:00:00Z'),
};

function setup() {
  const quota = {
    withQuota: vi.fn(
      async (_feature: string, _userId: string, fn: () => unknown) => fn(),
    ),
    status: vi.fn(async () => ({
      limit: 5,
      remaining: 3,
      resetAt: Date.UTC(2027, 0, 1),
    })),
  };
  const prisma = {
    userPreference: { findUnique: vi.fn(async () => null as unknown) },
    problem: {
      findMany: vi.fn(async () => [
        problem('p1'),
        problem('p2'),
        problem('p3'),
        problem('p4'),
      ]),
    },
    attempt: { findFirst: vi.fn() },
    attemptAnalysis: {
      create: vi.fn(async ({ data }: { data: object }) => ({
        ...data,
        createdAt: at('2026-12-08T00:00:00Z'),
      })),
      findUnique: vi.fn(),
    },
  };
  const service = new AiFeaturesService(
    quota as unknown as AiQuotaService,
    prisma as unknown as PrismaService,
  );
  return { quota, prisma, service };
}

describe('keepCandidatePicks', () => {
  const candidates = [problem('p1'), problem('p2'), problem('p3')];

  it('후보에 없는 문제와 중복은 버리고 순서를 지킨다', () => {
    const result = keepCandidatePicks(
      [
        { problemId: 'p3', reason: 'r3' },
        { problemId: 'ghost', reason: '없는 문제' },
        { problemId: 'p3', reason: '중복' },
        { problemId: 'p1', reason: 'r1' },
      ],
      candidates,
      5,
    );
    expect(result.map((r) => [r.problem.id, r.reason])).toEqual([
      ['p3', 'r3'],
      ['p1', 'r1'],
    ]);
  });

  it('count 개까지만, 문제는 공개 필드만', () => {
    const result = keepCandidatePicks(
      candidates.map((p) => ({ problemId: p.id, reason: 'r' })),
      candidates,
      2,
    );
    expect(result).toHaveLength(2);
    expect(result[0].problem).toEqual({
      id: 'p1',
      platform: 'leetcode',
      externalId: 'slug-p1',
      title: '문제 p1',
      url: 'https://leetcode.com/problems/slug-p1',
      temperature: 10,
      tags: [{ slug: 'array', name: '배열' }],
    });
  });
});

describe('AiFeaturesService.recommend', () => {
  it('recommend 한도를 쓰고 기본 3개를 카탈로그 문제로 준다', async () => {
    const { quota, service } = setup();
    const result = await service.recommend(user);
    expect(quota.withQuota).toHaveBeenCalledWith(
      'recommend',
      'u1',
      expect.any(Function),
    );
    expect(result.recommendations.map((r) => r.problem.id)).toEqual([
      'p1',
      'p2',
      'p3',
    ]);
  });

  it('count 만큼 준다', async () => {
    const { service } = setup();
    const result = await service.recommend(user, 1);
    expect(result.recommendations).toHaveLength(1);
  });

  it('설정이 없으면 모든 플랫폼, 있으면 설정의 플랫폼에서 아직 통과하지 않은 문제', async () => {
    const { prisma, service } = setup();
    await service.recommend(user);
    expect(prisma.problem.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          platform: { in: expect.arrayContaining(['leetcode', 'programmers']) },
          attempts: { none: { userId: 'u1', result: 'solved' } },
        },
      }),
    );

    prisma.userPreference.findUnique.mockResolvedValueOnce({
      platforms: ['programmers'],
    });
    await service.recommend(user);
    expect(prisma.problem.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ platform: { in: ['programmers'] } }),
      }),
    );
  });

  it('후보가 없으면 한도를 쓰지 않고 빈 목록', async () => {
    const { quota, prisma, service } = setup();
    prisma.problem.findMany.mockResolvedValueOnce([]);
    expect(await service.recommend(user)).toEqual({ recommendations: [] });
    expect(quota.withQuota).not.toHaveBeenCalled();
  });

  it('한도를 넘으면 예외가 그대로 나간다', async () => {
    const { quota, service } = setup();
    quota.withQuota.mockRejectedValueOnce(
      new AiQuotaExceededException({
        feature: 'recommend',
        limit: 5,
        remaining: 0,
        resetAt: Date.UTC(2027, 0, 1),
      }),
    );
    await expect(service.recommend(user)).rejects.toBeInstanceOf(
      AiQuotaExceededException,
    );
  });
});

describe('AiFeaturesService.analyze', () => {
  it('내 기록만 찾고, 없으면 404 attempt_not_found 이고 한도를 쓰지 않는다', async () => {
    const { quota, prisma, service } = setup();
    prisma.attempt.findFirst.mockResolvedValueOnce(null);
    const error = await service.analyze(user, 'a1').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toMatchObject({
      errorCode: 'attempt_not_found',
    });
    expect(prisma.attempt.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'a1', userId: 'u1' } }),
    );
    expect(quota.withQuota).not.toHaveBeenCalled();
  });

  it('처음이면 analysis 한도를 쓰고 저장한다', async () => {
    const { quota, prisma, service } = setup();
    prisma.attempt.findFirst.mockResolvedValueOnce({
      id: 'a1',
      aiAnalysis: null,
    });
    const result = await service.analyze(user, 'a1');
    expect(quota.withQuota).toHaveBeenCalledWith(
      'analysis',
      'u1',
      expect.any(Function),
    );
    expect(prisma.attemptAnalysis.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ attemptId: 'a1' }),
    });
    expect(result.createdAt.utc).toBe(Date.parse('2026-12-08T00:00:00Z'));
  });

  it('이미 분석했으면 한도를 쓰지 않고 저장된 결과', async () => {
    const { quota, prisma, service } = setup();
    prisma.attempt.findFirst.mockResolvedValueOnce({
      id: 'a1',
      aiAnalysis: analysisRow,
    });
    const result = await service.analyze(user, 'a1');
    expect(quota.withQuota).not.toHaveBeenCalled();
    expect(prisma.attemptAnalysis.create).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      summary: '저장된 요약',
      timeComplexity: 'O(1)',
    });
  });

  it('동시에 분석해 저장이 겹치면 먼저 저장된 결과를 준다', async () => {
    const { prisma, service } = setup();
    prisma.attempt.findFirst.mockResolvedValueOnce({
      id: 'a1',
      aiAnalysis: null,
    });
    prisma.attemptAnalysis.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    prisma.attemptAnalysis.findUnique.mockResolvedValueOnce(analysisRow);
    const result = await service.analyze(user, 'a1');
    expect(result.summary).toBe('저장된 요약');
  });
});

describe('AiFeaturesService.quotaStatus', () => {
  it('두 기능을 모두 담고 resetAt 은 DateResponse', async () => {
    const { quota, service } = setup();
    const result = await service.quotaStatus(user);
    expect(quota.status).toHaveBeenCalledWith('recommend', 'u1');
    expect(quota.status).toHaveBeenCalledWith('analysis', 'u1');
    expect(result.recommend).toMatchObject({ limit: 5, remaining: 3 });
    expect(result.analysis.resetAt.utc).toBe(Date.UTC(2027, 0, 1));
  });
});
