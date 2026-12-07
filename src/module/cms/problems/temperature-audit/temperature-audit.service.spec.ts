import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { TemperatureAuditQuery } from './temperature-audit.query.js';
import { TemperatureAuditService } from './temperature-audit.service.js';

const problem = (id: string, temperature: number, title = id) => ({
  id,
  platform: 'leetcode',
  externalId: id,
  title,
  temperature,
});
const group = (problemId: string, vote: string, n: number) => ({
  problemId,
  vote,
  _count: { _all: n },
});

function setup(problems: unknown[], groups: unknown[]) {
  const prisma = {
    problem: { findMany: vi.fn().mockResolvedValue(problems) },
    temperatureVote: { groupBy: vi.fn().mockResolvedValue(groups) },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  return new TemperatureAuditService(prisma as unknown as PrismaService);
}

const query = (over: Partial<TemperatureAuditQuery> = {}) =>
  Object.assign(new TemperatureAuditQuery(), over);

describe('TemperatureAuditService.list', () => {
  // up: 더 매움 쏠림 (raise), down: 덜 매움 쏠림 (lower), even: ok, few: 투표 부족, none: 투표 없음
  const problems = [
    problem('none', 50),
    problem('few', 50),
    problem('even', 50),
    problem('down', 70),
    problem('up', 30),
  ];
  const groups = [
    group('up', 'harder', 9),
    group('up', 'fit', 1),
    group('down', 'easier', 6),
    group('down', 'fit', 4),
    group('even', 'fit', 10),
    group('few', 'harder', 3),
  ];

  it('문제별로 투표를 세고 판정한다', async () => {
    const page = await setup(problems, groups).list(query());
    const up = page.items.find((i) => i.id === 'up');

    expect(up).toEqual({
      ...problem('up', 30),
      votes: { easier: 0, fit: 1, harder: 9, total: 10 },
      skew: 0.9,
      verdict: 'raise',
      suggestedTemperature: 40,
    });
    expect(page.items.find((i) => i.id === 'none')).toMatchObject({
      votes: { easier: 0, fit: 0, harder: 0, total: 0 },
      verdict: 'insufficient',
    });
  });

  it('조정이 필요한 것 먼저, 그 안에서 |skew| 큰 순, 투표 부족은 마지막', async () => {
    const page = await setup(problems, groups).list(query());

    expect(page.items.map((i) => i.id)).toEqual([
      'up', // raise, |skew| 0.9
      'down', // lower, |skew| 0.6
      'even', // ok
      'few', // insufficient, 3표
      'none', // insufficient, 0표
    ]);
  });

  it('verdict 로 거르고 total 은 거른 뒤의 개수', async () => {
    const page = await setup(problems, groups).list(
      query({ verdict: 'insufficient' }),
    );

    expect(page.items.map((i) => i.id)).toEqual(['few', 'none']);
    expect(page.total).toBe(2);
  });

  it('page, size 로 자른다', async () => {
    const page = await setup(problems, groups).list(
      query({ page: 2, size: 2 }),
    );

    expect(page.items.map((i) => i.id)).toEqual(['even', 'few']);
    expect(page.pagination).toEqual({
      page: 2,
      size: 2,
      total: 5,
      totalPages: 3,
    });
  });
});
