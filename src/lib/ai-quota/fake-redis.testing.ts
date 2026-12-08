import { CONSUME_SCRIPT, REFUND_SCRIPT } from './ai-quota.scripts.js';

/** 테스트용 가짜 Redis. Lua 의미를 TS 로 흉내 낸다 (실제 Redis 에서의 동작은 검증하지 않는다) */
type EvalOptions = { keys: string[]; arguments: string[] };

export function fakeRedis() {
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
