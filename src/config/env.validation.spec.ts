import { describe, expect, it } from 'vitest';
import { NodeEnv, validate } from './env.validation.js';
import { LlmProvider } from './namespace/llm.config.js';

const requiredEnv = {
  NODE_ENV: NodeEnv.DEV,
  DATABASE_URL: 'postgresql://localhost:5432/app',
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
  REDIS_HOST: 'localhost',
};

describe('validate', () => {
  it('accepts the minimum environment without an LLM provider or keys', () => {
    const config = validate(requiredEnv);

    expect(config.LLM_PROVIDER).toBeUndefined();
    expect(config.AI_RECOMMEND_DAILY_LIMIT).toBe(5);
    expect(config.AI_ANALYSIS_DAILY_LIMIT).toBe(5);
  });

  it('requires the Anthropic key when Anthropic is selected', () => {
    expect(() =>
      validate({ ...requiredEnv, LLM_PROVIDER: LlmProvider.ANTHROPIC }),
    ).toThrow('ANTHROPIC_API_KEY');
  });

  it('accepts Anthropic with its API key', () => {
    const config = validate({
      ...requiredEnv,
      LLM_PROVIDER: LlmProvider.ANTHROPIC,
      ANTHROPIC_API_KEY: 'test-key',
    });

    expect(config.LLM_PROVIDER).toBe(LlmProvider.ANTHROPIC);
    expect(config.ANTHROPIC_API_KEY).toBe('test-key');
  });

  it('rejects an unknown LLM provider', () => {
    expect(() => validate({ ...requiredEnv, LLM_PROVIDER: 'unknown' })).toThrow(
      'LLM_PROVIDER',
    );
  });

  it.each(['AI_RECOMMEND_DAILY_LIMIT', 'AI_ANALYSIS_DAILY_LIMIT'] as const)(
    'validates %s as a non-negative integer',
    (key) => {
      expect(validate({ ...requiredEnv, [key]: '0' })[key]).toBe(0);
      expect(() => validate({ ...requiredEnv, [key]: '-1' })).toThrow(key);
      expect(() => validate({ ...requiredEnv, [key]: '1.5' })).toThrow(key);
    },
  );
});
