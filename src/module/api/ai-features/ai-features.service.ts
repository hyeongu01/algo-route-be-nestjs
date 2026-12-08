import { Injectable } from '@nestjs/common';
import { AiQuotaService } from '@/lib/ai-quota/ai-quota.service.js';
import type { User } from '@/lib/prisma/generated/client.js';
import {
  AiQuotaItemResponse,
  type AiQuotaResponse,
  type AnalysisResponse,
  type RecommendationResponse,
} from './type/ai-features.response.type.js';

/**
 * AI 기능. 지금은 LLM 을 호출하지 않고 더미 응답만 돌려준다.
 * 한도 차감·환불은 AiQuotaService.withQuota 가 맡으므로, 실제 호출을 붙일 때는
 * 콜백 안의 더미 값만 LlmService 호출로 바꾸면 된다.
 */
@Injectable()
export class AiFeaturesService {
  constructor(private readonly quota: AiQuotaService) {}

  async quotaStatus(user: User): Promise<AiQuotaResponse> {
    const [recommend, analysis] = await Promise.all([
      this.quota.status('recommend', user.id),
      this.quota.status('analysis', user.id),
    ]);
    return {
      recommend: AiQuotaItemResponse.from(recommend),
      analysis: AiQuotaItemResponse.from(analysis),
    };
  }

  recommend(user: User): Promise<RecommendationResponse> {
    return this.quota.withQuota('recommend', user.id, () => ({
      // TODO: LlmService 로 사용자 선호·풀이 기록 기반 추천
      recommendations: [
        { title: '(더미) 두 수의 합', reason: '더미 응답입니다.' },
      ],
    }));
  }

  analyze(user: User, recordId: string): Promise<AnalysisResponse> {
    return this.quota.withQuota('analysis', user.id, () => ({
      // TODO: recordId 의 풀이를 조회해 LlmService 로 분석 (본인 기록인지 확인)
      summary: `(더미) ${recordId} 분석 결과`,
      timeComplexity: 'O(n)',
      suggestions: ['더미 응답입니다.'],
    }));
  }
}
