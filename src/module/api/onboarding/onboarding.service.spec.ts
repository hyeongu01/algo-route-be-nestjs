import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { OnboardingService } from './onboarding.service.js';

const at = new Date('2026-12-07T00:00:00Z');

interface P {
  id: string;
  platform: 'leetcode' | 'programmers';
  externalId: string;
  temperature: number;
}
const problem = (
  platform: P['platform'],
  externalId: string,
  temperature = 30,
) => ({
  id: `${platform}-${externalId}`,
  platform,
  externalId,
  title: externalId,
  url: 'https://example.com',
  summary: '',
  constraints: '',
  temperature,
  tags: [],
});

function setup() {
  const prisma = {
    problem: { findMany: vi.fn() },
    userOnboarding: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn(({ create }: { create: Record<string, unknown> }) =>
        Promise.resolve({ completedAt: at, ...create }),
      ),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    userPreference: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn(({ create }: { create: Record<string, unknown> }) =>
        Promise.resolve({ updatedAt: at, ...create }),
      ),
    },
    $transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
  };
  const service = new OnboardingService(prisma as unknown as PrismaService);
  return { service, prisma };
}

describe('OnboardingService.probes', () => {
  it('구간마다 플랫폼을 번갈아 최대 2개, 빈 구간은 건너뛴다', async () => {
    const { service, prisma } = setup();
    // 호출 순서: [band0 lc, band0 pg, band1 lc, band1 pg, ...]
    const results: ReturnType<typeof problem>[][] = [
      [problem('leetcode', 'a'), problem('leetcode', 'b')], // band0 lc
      [problem('programmers', '1'), problem('programmers', '2')], // band0 pg
      [problem('leetcode', 'c'), problem('leetcode', 'd')], // band1 lc
      [], // band1 pg
      [], // band2 lc
      [], // band2 pg (band2 빈 구간)
      [], // band3 lc
      [problem('programmers', '3')], // band3 pg
      [problem('leetcode', 'e')], // band4 lc
      [problem('programmers', '4'), problem('programmers', '5')], // band4 pg
    ];
    let i = 0;
    prisma.problem.findMany.mockImplementation(() =>
      Promise.resolve(results[i++]),
    );

    const res = await service.probes();

    expect(res.map((p) => `${p.platform}:${p.externalId}`)).toEqual([
      'leetcode:a',
      'programmers:1', // band0: lc[0], pg[0]
      'leetcode:c',
      'leetcode:d', // band1: pg 없음 -> lc 로 채움
      'programmers:3', // band3
      'leetcode:e',
      'programmers:4', // band4
    ]);
    expect(res.every((p) => p.my === null)).toBe(true);
    expect(prisma.problem.findMany).toHaveBeenCalledTimes(10);
    expect(prisma.problem.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { platform: 'leetcode', temperature: { gte: 0, lte: 19 } },
        orderBy: { externalId: 'asc' },
        take: 2,
      }),
    );
    expect(prisma.problem.findMany).toHaveBeenNthCalledWith(
      10,
      expect.objectContaining({
        where: { platform: 'programmers', temperature: { gte: 80, lte: 100 } },
      }),
    );
  });
});

describe('OnboardingService.saveOnboarding', () => {
  const found: P[] = [
    { id: 'p1', platform: 'leetcode', externalId: 'a', temperature: 20 },
    { id: 'p2', platform: 'programmers', externalId: '1', temperature: 70 },
  ];

  it('중복은 마지막 답만 쓰고, 없는 문제는 무시하고, DB 온도로 계산해 upsert 한다', async () => {
    const { service, prisma } = setup();
    prisma.problem.findMany.mockResolvedValue(found);

    const res = await service.saveOnboarding('u1', {
      answers: [
        { platform: 'leetcode', externalId: 'a', easy: false },
        { platform: 'leetcode', externalId: 'ghost', easy: true },
        { platform: 'programmers', externalId: '1', easy: false },
        { platform: 'leetcode', externalId: 'a', easy: true }, // 마지막 답
      ],
    });

    expect(prisma.problem.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { platform: 'leetcode', externalId: 'a' },
          { platform: 'leetcode', externalId: 'ghost' },
          { platform: 'programmers', externalId: '1' },
        ],
      },
      select: { id: true, platform: true, externalId: true, temperature: true },
    });
    const answers = [
      {
        problemId: 'p1',
        platform: 'leetcode',
        externalId: 'a',
        temperature: 20,
        easy: true,
      },
      {
        problemId: 'p2',
        platform: 'programmers',
        externalId: '1',
        temperature: 70,
        easy: false,
      },
    ];
    // 20 쉬움, 70 어려움 -> 컷오프 20~60 -> 평균 40
    expect(prisma.userOnboarding.upsert).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      create: { userId: 'u1', temperature: 40, answers },
      update: {
        temperature: 40,
        answers,
        completedAt: expect.any(Date) as Date,
      },
    });
    expect(res.temperature).toBe(40);
    expect(res.answers.map((a) => a.externalId)).toEqual(['a', '1']);
  });

  it('아는 문제가 하나도 없으면 400 (errorCode)', async () => {
    const { service, prisma } = setup();
    prisma.problem.findMany.mockResolvedValue([]);

    const err = await service
      .saveOnboarding('u1', {
        answers: [{ platform: 'leetcode', externalId: 'x', easy: true }],
      })
      .catch((e: unknown) => e);

    expect(err).toBeInstanceOf(BadRequestException);
    expect((err as BadRequestException).getResponse()).toMatchObject({
      errorCode: 'onboarding_no_known_problems',
    });
    expect(prisma.userOnboarding.upsert).not.toHaveBeenCalled();
  });
});

describe('OnboardingService.deleteOnboarding', () => {
  it('내 행을 deleteMany 로 지운다 (없어도 성공)', async () => {
    const { service, prisma } = setup();
    await expect(service.deleteOnboarding('u1')).resolves.toBeUndefined();
    expect(prisma.userOnboarding.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });
});

describe('OnboardingService.updatePreferences', () => {
  it('생략한 필드는 update 에 넣지 않고, create 는 기본값을 쓴다', async () => {
    const { service, prisma } = setup();

    const res = await service.updatePreferences('u1', {
      defaultLanguage: 'python',
    });

    expect(prisma.userPreference.upsert).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      create: {
        userId: 'u1',
        platforms: ['programmers', 'leetcode'],
        defaultLanguage: 'python',
      },
      update: { defaultLanguage: 'python' },
    });
    expect(res.platforms).toEqual(['programmers', 'leetcode']);
  });

  it('defaultLanguage: null 은 지정 안 함으로 update 한다', async () => {
    const { service, prisma } = setup();

    await service.updatePreferences('u1', { defaultLanguage: null });

    expect(prisma.userPreference.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { defaultLanguage: null } }),
    );
  });

  it('platforms 만 보내면 platforms 만 바꾼다 (null 은 생략으로 취급)', async () => {
    const { service, prisma } = setup();

    await service.updatePreferences('u1', { platforms: ['leetcode'] });
    expect(prisma.userPreference.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({ update: { platforms: ['leetcode'] } }),
    );

    await service.updatePreferences('u1', {
      platforms: null as unknown as undefined,
    });
    expect(prisma.userPreference.upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({ update: {} }),
    );
  });
});

describe('OnboardingService.settings', () => {
  it('행이 없으면 onboarding null, 기본 설정 (updatedAt null)', async () => {
    const { service } = setup();

    expect(await service.settings('u1')).toEqual({
      onboarding: null,
      preferences: {
        platforms: ['programmers', 'leetcode'],
        defaultLanguage: null,
        updatedAt: null,
      },
    });
  });

  it('저장된 행이 있으면 응답 형식으로 돌려준다', async () => {
    const { service, prisma } = setup();
    prisma.userOnboarding.findUnique.mockResolvedValue({
      userId: 'u1',
      temperature: 50,
      answers: [],
      completedAt: at,
    });
    prisma.userPreference.findUnique.mockResolvedValue({
      userId: 'u1',
      platforms: ['leetcode'],
      defaultLanguage: 'cpp',
      updatedAt: at,
    });

    const res = await service.settings('u1');

    expect(res.onboarding?.temperature).toBe(50);
    expect(res.preferences.platforms).toEqual(['leetcode']);
    expect(res.preferences.updatedAt?.utc).toBe(at.getTime());
  });
});
