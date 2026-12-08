import { Injectable, NotFoundException } from '@nestjs/common';
import { AiQuotaService } from '@/lib/ai-quota/ai-quota.service.js';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import { isUniqueViolation } from '@/lib/prisma/prisma-errors.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { Platform } from '@/lib/prisma/generated/enums.js';
import {
  toProblemSummary,
  type ProblemWithTags,
} from '@/module/api/problems/problem.mapper.js';
import { RECOMMEND_COUNT_DEFAULT } from './dto/ai-features.body.js';
import {
  AiQuotaItemResponse,
  type AiQuotaResponse,
  type RecommendationResponse,
  type RecommendedProblemResponse,
} from './type/ai-features.response.type.js';
import { AnalysisResponse } from './type/analysis.response.type.js';

/** 추천 후보 수. LLM 은 이 안에서만 고른다 */
const CANDIDATE_LIMIT = 30;

/** LLM 이 고른 추천 한 건 (문제 id 와 이유) */
export interface RecommendationPick {
  problemId: string;
  reason: string;
}

/**
 * LLM 이 고른 추천 중 후보(카탈로그에 실제 있는 문제)에 있는 것만 남긴다.
 * 없는 id·중복은 버리고 count 개까지. 순서는 picks 순서.
 */
export function keepCandidatePicks(
  picks: RecommendationPick[],
  candidates: ProblemWithTags[],
  count: number,
): RecommendedProblemResponse[] {
  const byId = new Map(candidates.map((p) => [p.id, p]));
  const result: RecommendedProblemResponse[] = [];
  for (const pick of picks) {
    const problem = byId.get(pick.problemId);
    if (!problem) continue;
    byId.delete(pick.problemId);
    result.push({ problem: toProblemSummary(problem), reason: pick.reason });
    if (result.length >= count) break;
  }
  return result;
}

/**
 * AI 기능. 지금은 LLM 을 호출하지 않고 더미 응답만 돌려준다.
 * 한도 차감·환불은 AiQuotaService.withQuota 가 맡으므로, 실제 호출을 붙일 때는
 * 콜백 안의 더미 값만 LlmService 호출로 바꾸면 된다.
 */
@Injectable()
export class AiFeaturesService {
  constructor(
    private readonly quota: AiQuotaService,
    private readonly prisma: PrismaService,
  ) {}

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

  /**
   * 사용자 설정의 플랫폼에서 아직 통과하지 않은 문제를 후보로 뽑고 그중에서 추천한다.
   * 후보가 없으면 한도를 쓰지 않고 빈 목록.
   */
  async recommend(
    user: User,
    count = RECOMMEND_COUNT_DEFAULT,
  ): Promise<RecommendationResponse> {
    const candidates = await this.findCandidates(user.id);
    if (candidates.length === 0) return { recommendations: [] };

    return this.quota.withQuota('recommend', user.id, () => {
      // TODO: LlmService 로 후보 중에서 고르게 한다 (사용자 온도·풀이 기록 문맥)
      const picks: RecommendationPick[] = candidates.map((p) => ({
        problemId: p.id,
        reason: '(더미) 아직 풀지 않은 문제입니다.',
      }));
      return { recommendations: keepCandidatePicks(picks, candidates, count) };
    });
  }

  /**
   * 내 풀이 기록을 분석한다. 기록당 한 번만 분석해 저장하고,
   * 이미 분석했으면 한도를 쓰지 않고 저장된 결과를 준다.
   * 없는 기록이거나 남의 기록이면 404 (error.code: attempt_not_found).
   */
  async analyze(user: User, recordId: string): Promise<AnalysisResponse> {
    const attempt = await this.prisma.attempt.findFirst({
      where: { id: recordId, userId: user.id },
      include: { aiAnalysis: true },
    });
    if (!attempt) {
      throw new NotFoundException({
        message: '풀이 기록을 찾을 수 없습니다',
        errorCode: 'attempt_not_found',
      });
    }
    if (attempt.aiAnalysis) return AnalysisResponse.from(attempt.aiAnalysis);

    try {
      const saved = await this.quota.withQuota('analysis', user.id, () =>
        // TODO: attempt.code·problem 문맥으로 LlmService 분석
        this.prisma.attemptAnalysis.create({
          data: {
            attemptId: attempt.id,
            summary: '(더미) 분석 결과',
            timeComplexity: 'O(n)',
            suggestions: ['더미 응답입니다.'],
          },
        }),
      );
      return AnalysisResponse.from(saved);
    } catch (error) {
      // 같은 기록을 동시에 분석했다: 먼저 저장된 쪽을 준다 (이쪽 차감은 withQuota 가 되돌렸다)
      if (!isUniqueViolation(error)) throw error;
      const existing = await this.prisma.attemptAnalysis.findUnique({
        where: { attemptId: attempt.id },
      });
      if (!existing) throw error;
      return AnalysisResponse.from(existing);
    }
  }

  private async findCandidates(userId: string): Promise<ProblemWithTags[]> {
    const preference = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { platforms: true },
    });
    const platforms = preference?.platforms.length
      ? preference.platforms
      : Object.values(Platform);

    return this.prisma.problem.findMany({
      where: {
        platform: { in: platforms },
        attempts: { none: { userId, result: 'solved' } },
      },
      include: {
        tags: { include: { tag: true }, orderBy: { tag: { slug: 'asc' } } },
      },
      orderBy: [{ temperature: 'asc' }, { id: 'asc' }],
      take: CANDIDATE_LIMIT,
    });
  }
}
