import { HttpException, HttpStatus } from '@nestjs/common';
import type { AiQuotaFeature } from './ai-quota.config.js';

export class AiQuotaExceededException extends HttpException {
  constructor(details: {
    feature: AiQuotaFeature;
    limit: number;
    remaining: number;
    resetAt: number;
  }) {
    super(
      {
        message: 'AI 일일 사용 한도를 초과했습니다.',
        errorCode: 'AI_QUOTA_EXCEEDED',
        details,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
