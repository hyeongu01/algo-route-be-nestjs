import { registerAs } from '@nestjs/config';

export enum LlmProvider {
  ANTHROPIC = 'anthropic',
  OPENAI = 'openai',
  OPENROUTER = 'openrouter',
}

export const llmConfig = registerAs('llm', () => ({
  provider: process.env.LLM_PROVIDER as LlmProvider | undefined,
  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  openaiApiKey: process.env.OPENAI_API_KEY,
  openrouterApiKey: process.env.OPENROUTER_API_KEY,
}));
