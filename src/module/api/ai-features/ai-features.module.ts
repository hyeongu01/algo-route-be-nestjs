import { Module } from '@nestjs/common';
import { AiQuotaModule } from '@/lib/ai-quota/ai-quota.module.js';
import { AiFeaturesController } from './ai-features.controller.js';
import { AiFeaturesService } from './ai-features.service.js';

/** AI 기능 (/api/v1/ai). 한도는 AiQuotaModule 이 맡는다 */
@Module({
  imports: [AiQuotaModule],
  controllers: [AiFeaturesController],
  providers: [AiFeaturesService],
})
export class AiFeaturesModule {}
