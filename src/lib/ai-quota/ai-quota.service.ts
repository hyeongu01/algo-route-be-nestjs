import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { RedisService } from '@/lib/redis/redis.service.js';
import { aiQuotaConfig, type AiQuotaFeature } from './ai-quota.config.js';
import { AiQuotaExceededException } from './ai-quota-exceeded.exception.js';
import { CONSUME_SCRIPT, REFUND_SCRIPT } from './ai-quota.scripts.js';

const QUOTA_TTL_SECONDS = 108_000;

function quotaKey(userId: string, now = new Date()): string {
  const day = now.toISOString().slice(0, 10).replaceAll('-', '');
  return `ai:quota:${userId}:${day}`;
}

@Injectable()
export class AiQuotaService {
  private readonly logger = new Logger(AiQuotaService.name);

  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(aiQuotaConfig.KEY)
    private readonly limits: ConfigType<typeof aiQuotaConfig>,
  ) {}

  async consume(feature: AiQuotaFeature, userId: string): Promise<string> {
    const now = new Date();
    const key = quotaKey(userId, now);
    const limit = this.limits[feature];
    const accepted = await this.redis.getClient().eval(CONSUME_SCRIPT, {
      keys: [key],
      arguments: [feature, String(limit), String(QUOTA_TTL_SECONDS)],
    });

    if (accepted === 0) {
      const resetAt = Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + 1,
      );
      throw new AiQuotaExceededException({
        feature,
        limit,
        remaining: 0,
        resetAt,
      });
    }

    return key;
  }

  async refund(
    feature: AiQuotaFeature,
    userId: string,
    key = quotaKey(userId),
  ): Promise<void> {
    await this.redis.getClient().eval(REFUND_SCRIPT, {
      keys: [key],
      arguments: [feature],
    });
  }

  async remaining(feature: AiQuotaFeature, userId: string): Promise<number> {
    const used = await this.redis.getClient().hGet(quotaKey(userId), feature);
    return Math.max(0, this.limits[feature] - Number(used ?? 0));
  }

  /** 오늘 한도, 남은 횟수, 리셋 시각(다음 UTC 자정, epoch ms) */
  async status(
    feature: AiQuotaFeature,
    userId: string,
  ): Promise<{ limit: number; remaining: number; resetAt: number }> {
    const now = new Date();
    return {
      limit: this.limits[feature],
      remaining: await this.remaining(feature, userId),
      resetAt: Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + 1,
      ),
    };
  }

  async withQuota<T>(
    feature: AiQuotaFeature,
    userId: string,
    fn: () => T | Promise<T>,
  ): Promise<T> {
    const key = await this.consume(feature, userId);
    try {
      return await fn();
    } catch (error) {
      try {
        await this.refund(feature, userId, key);
      } catch (refundError) {
        this.logger.warn({ message: 'AI quota refund failed', refundError });
      }
      throw error;
    }
  }
}
