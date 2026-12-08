import { Test, type TestingModule } from '@nestjs/testing';
import { RedisService } from '@/lib/redis/redis.service.js';
import { aiQuotaConfig } from './ai-quota.config.js';
import { AiQuotaExceededException } from './ai-quota-exceeded.exception.js';
import { AiQuotaModule } from './ai-quota.module.js';
import { CONSUME_SCRIPT, REFUND_SCRIPT } from './ai-quota.scripts.js';
import { AiQuotaService } from './ai-quota.service.js';

type EvalOptions = { keys: string[]; arguments: string[] };

function fakeRedis() {
  const hashes = new Map<string, Map<string, number>>();
  const expirations = new Map<string, number>();

  return {
    expirations,
    hGet: vi.fn(async (key: string, feature: string) => {
      const used = hashes.get(key)?.get(feature);
      return used === undefined ? null : String(used);
    }),
    eval: vi.fn(async (script: string, options: EvalOptions) => {
      const [key] = options.keys;
      const [feature, limit, ttl] = options.arguments;
      const hash = hashes.get(key) ?? new Map<string, number>();
      const used = hash.get(feature) ?? 0;

      if (script === CONSUME_SCRIPT) {
        hashes.set(key, hash);
        hash.set(feature, used + 1);
        if (!expirations.has(key)) {
          expirations.set(key, Date.now() + Number(ttl) * 1000);
        }
        if (used + 1 > Number(limit)) {
          hash.set(feature, used);
          return 0;
        }
        return 1;
      }

      if (script === REFUND_SCRIPT) {
        if (used <= 0) return 0;
        hash.set(feature, used - 1);
        return used - 1;
      }

      throw new Error('Unknown quota script');
    }),
  };
}

describe(AiQuotaService.name, () => {
  let client: ReturnType<typeof fakeRedis>;
  let module: TestingModule;
  let service: AiQuotaService;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T23:59:59.999Z'));
    client = fakeRedis();
    module = await Test.createTestingModule({ imports: [AiQuotaModule] })
      .overrideProvider(RedisService)
      .useValue({ getClient: () => client })
      .overrideProvider(aiQuotaConfig.KEY)
      .useValue({ recommend: 2, analysis: 1 })
      .compile();
    service = module.get(AiQuotaService);
  });

  afterEach(async () => {
    vi.useRealTimers();
    await module?.close();
  });

  it('rejects at the limit without invoking the callback or charging again', async () => {
    const fn = vi.fn(() => 'result');
    await expect(service.withQuota('recommend', 'u1', fn)).resolves.toBe(
      'result',
    );
    await service.consume('recommend', 'u1');

    const attempt = service.withQuota('recommend', 'u1', fn);
    await expect(attempt).rejects.toBeInstanceOf(AiQuotaExceededException);
    await expect(attempt).rejects.toMatchObject({
      status: 429,
      response: {
        errorCode: 'AI_QUOTA_EXCEEDED',
        details: {
          feature: 'recommend',
          limit: 2,
          remaining: 0,
          resetAt: Date.UTC(2027, 0, 1),
        },
      },
    });
    expect(fn).toHaveBeenCalledTimes(1);
    await service.refund('recommend', 'u1');
    await expect(service.remaining('recommend', 'u1')).resolves.toBe(1);
  });

  it('sets a 30-hour TTL once per key', async () => {
    vi.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
    const createdAt = Date.now();
    const key = await service.consume('recommend', 'u1');
    expect(key).toBe('ai:quota:u1:20261231');
    expect(client.eval).toHaveBeenCalledWith(CONSUME_SCRIPT, {
      keys: [key],
      arguments: ['recommend', '2', '108000'],
    });
    vi.setSystemTime(createdAt + 1);
    await service.consume('analysis', 'u1');
    expect(client.expirations.get(key)).toBe(createdAt + 108_000_000);
  });

  it('tracks each feature and user independently', async () => {
    await service.consume('analysis', 'u1');
    await expect(service.remaining('analysis', 'u1')).resolves.toBe(0);
    await expect(service.remaining('recommend', 'u1')).resolves.toBe(2);
    await expect(service.remaining('analysis', 'u2')).resolves.toBe(1);
  });

  it('refunds without going below zero or creating a missing key', async () => {
    const key = await service.consume('recommend', 'u1');
    await service.refund('recommend', 'u1');
    await service.refund('recommend', 'u1');
    await service.refund('recommend', 'u2');

    await expect(client.hGet(key, 'recommend')).resolves.toBe('0');
    await expect(
      client.hGet('ai:quota:u2:20261231', 'recommend'),
    ).resolves.toBeNull();
    await expect(service.remaining('recommend', 'u1')).resolves.toBe(2);
  });

  it('uses a new key at UTC midnight and refunds a failed call to the old key', async () => {
    const error = new Error('AI call failed');
    const fn = vi.fn(async () => {
      vi.setSystemTime(new Date('2027-01-01T00:00:00.000Z'));
      await expect(service.remaining('recommend', 'u1')).resolves.toBe(2);
      await expect(service.consume('recommend', 'u1')).resolves.toBe(
        'ai:quota:u1:20270101',
      );
      throw error;
    });

    await expect(service.withQuota('recommend', 'u1', fn)).rejects.toBe(error);
    await expect(
      client.hGet('ai:quota:u1:20261231', 'recommend'),
    ).resolves.toBe('0');
    await expect(service.remaining('recommend', 'u1')).resolves.toBe(1);
  });
});

describe('aiQuotaConfig', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('reads separate limits and accepts zero', () => {
    vi.stubEnv('AI_RECOMMEND_DAILY_LIMIT', '0');
    vi.stubEnv('AI_ANALYSIS_DAILY_LIMIT', ' 12 ');
    expect(aiQuotaConfig()).toEqual({ recommend: 0, analysis: 12 });
  });

  it.each([undefined, '', '-1', '2.5', '3oops'])(
    'defaults when the limit is %s',
    (value) => {
      vi.stubEnv('AI_RECOMMEND_DAILY_LIMIT', value);
      vi.stubEnv('AI_ANALYSIS_DAILY_LIMIT', value);
      expect(aiQuotaConfig()).toEqual({ recommend: 5, analysis: 5 });
    },
  );
});
