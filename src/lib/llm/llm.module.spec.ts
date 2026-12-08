import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { llmConfig, LlmProvider } from '@/config/namespace/llm.config.js';
import { LlmModule } from './llm.module.js';
import { LlmService } from './llm.service.js';

function compileLlmModule(provider?: LlmProvider) {
  vi.stubEnv('LLM_PROVIDER', provider);
  vi.stubEnv('ANTHROPIC_API_KEY', undefined);

  return Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [llmConfig],
      }),
      LlmModule,
    ],
  }).compile();
}

describe('LlmModule', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('starts without an LLM provider and fails locally on generation', async () => {
    const module = await compileLlmModule();

    try {
      await module.init();
      await expect(module.get(LlmService).test()).rejects.toThrow(
        'LLM is disabled',
      );
    } finally {
      await module.close();
    }
  });

  it.each([
    [LlmProvider.OPENAI, '@ai-sdk/openai'],
    [LlmProvider.OPENROUTER, '@openrouter/ai-sdk-provider'],
  ])('reports the missing SDK for %s during startup', async (provider, sdk) => {
    await expect(compileLlmModule(provider)).rejects.toThrow(
      `LLM_PROVIDER=${provider} requires ${sdk}, which is not installed.`,
    );
  });
});
