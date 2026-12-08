import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RedisModule } from '@/lib/redis/redis.module.js';
import { aiQuotaConfig } from './ai-quota.config.js';
import { AiQuotaService } from './ai-quota.service.js';

@Module({
  imports: [RedisModule, ConfigModule.forFeature(aiQuotaConfig)],
  providers: [AiQuotaService],
  exports: [AiQuotaService],
})
export class AiQuotaModule {}
