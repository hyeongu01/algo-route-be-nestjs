import { registerAs } from '@nestjs/config';

const DEFAULT_DAILY_LIMIT = 5;

function dailyLimit(value: string | undefined): number {
  const input = value?.trim() ?? '';
  const limit = Number(input);
  return /^\d+$/.test(input) && Number.isSafeInteger(limit)
    ? limit
    : DEFAULT_DAILY_LIMIT;
}

export const aiQuotaConfig = registerAs('aiQuota', () => ({
  recommend: dailyLimit(process.env.AI_RECOMMEND_DAILY_LIMIT),
  analysis: dailyLimit(process.env.AI_ANALYSIS_DAILY_LIMIT),
}));

export type AiQuotaFeature = keyof ReturnType<typeof aiQuotaConfig>;
