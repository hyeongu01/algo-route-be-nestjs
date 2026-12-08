import { Module } from '@nestjs/common';
import { AiModule, type AiModuleOptions } from '@nestjs/ai';
import type { ConfigType } from '@nestjs/config';
import { createAnthropic } from '@ai-sdk/anthropic';
import { llmConfig, LlmProvider } from '@/config/namespace/llm.config.js';
import { LlmService } from './llm.service.js';

function llmDisabled(): never {
  throw new Error('LLM is disabled. Set LLM_PROVIDER to enable it.');
}

@Module({
  imports: [
    AiModule.forRootAsync({
      inject: [llmConfig.KEY],
      modelNames: ['default', 'main', 'heavy', 'dev'],
      useFactory: ({
        provider,
        anthropicApiKey,
      }: ConfigType<typeof llmConfig>): AiModuleOptions => {
        switch (provider) {
          case undefined: {
            // AiModule requires a model at startup. These aliases fail locally if called.
            const disabled = {
              specificationVersion: 'v4' as const,
              provider: 'disabled',
              modelId: 'disabled',
              supportedUrls: {},
              doGenerate: llmDisabled,
              doStream: llmDisabled,
            };
            return {
              models: {
                default: disabled,
                main: disabled,
                heavy: disabled,
                dev: disabled,
              },
            };
          }
          case LlmProvider.ANTHROPIC: {
            const anthropic = createAnthropic({ apiKey: anthropicApiKey });
            const haiku = anthropic('claude-haiku-5-5');
            return {
              models: {
                default: haiku,
                main: {
                  model: anthropic('claude-sonnet-5-5'),
                  fallback: 'default',
                },
                heavy: {
                  model: anthropic('claude-opus-5-5'),
                  fallback: 'default',
                },
                dev: haiku,
              },
            };
          }
          case LlmProvider.OPENAI:
            throw new Error(
              'LLM_PROVIDER=openai requires @ai-sdk/openai, which is not installed.',
            );
          case LlmProvider.OPENROUTER:
            throw new Error(
              'LLM_PROVIDER=openrouter requires @openrouter/ai-sdk-provider, which is not installed.',
            );
        }
      },
    }),
  ],
  providers: [LlmService],
  exports: [LlmService],
})
export class LlmModule {}
