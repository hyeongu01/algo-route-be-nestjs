import { AiQuotaExceededException } from '@/lib/ai-quota/ai-quota-exceeded.exception.js';
import type { AiQuotaService } from '@/lib/ai-quota/ai-quota.service.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { AiFeaturesService } from './ai-features.service.js';

const user = { id: 'u1' } as User;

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
  const service = new AiFeaturesService(quota as unknown as AiQuotaService);
  return { quota, service };
}

describe('AiFeaturesService', () => {
  it('추천은 recommend 한도를 쓰고 더미 응답을 준다', async () => {
    const { quota, service } = setup();
    const result = await service.recommend(user);
    expect(quota.withQuota).toHaveBeenCalledWith(
      'recommend',
      'u1',
      expect.any(Function),
    );
    expect(result.recommendations).toHaveLength(1);
  });

  it('분석은 analysis 한도를 쓰고 recordId 를 응답에 담는다', async () => {
    const { quota, service } = setup();
    const result = await service.analyze(user, 'rec-1');
    expect(quota.withQuota).toHaveBeenCalledWith(
      'analysis',
      'u1',
      expect.any(Function),
    );
    expect(result.summary).toContain('rec-1');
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

  it('사용량 조회는 두 기능을 모두 담고 resetAt 은 DateResponse', async () => {
    const { quota, service } = setup();
    const result = await service.quotaStatus(user);
    expect(quota.status).toHaveBeenCalledWith('recommend', 'u1');
    expect(quota.status).toHaveBeenCalledWith('analysis', 'u1');
    expect(result.recommend).toMatchObject({ limit: 5, remaining: 3 });
    expect(result.analysis.resetAt.utc).toBe(Date.UTC(2027, 0, 1));
  });
});
