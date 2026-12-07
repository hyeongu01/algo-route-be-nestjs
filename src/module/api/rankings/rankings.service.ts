import { Injectable } from '@nestjs/common';
import { Paginated } from '@/common/pagination/paginated.js';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { buildRanking, type RankingEntry } from './ranking.calc.js';
import type { RankingListQuery, RankingPeriod } from './dto/ranking.query.js';
import {
  MyRankingResponse,
  RankingItemResponse,
  type RankingUserResponse,
} from './type/ranking.response.type.js';

/** 요청마다 즉석 집계 (캐시 없음). 성공 기록이 수만 건을 넘으면 캐시·집계 테이블을 검토한다 */
@Injectable()
export class RankingsService {
  constructor(private readonly prisma: PrismaService) {}

  private async entries(
    period: RankingPeriod,
    now = new Date(),
  ): Promise<RankingEntry[]> {
    const groups = await this.prisma.attempt.groupBy({
      by: ['userId', 'problemId'],
      where: { result: 'solved' },
      _min: { createdAt: true },
    });
    const problems = await this.prisma.problem.findMany({
      where: { id: { in: [...new Set(groups.map((g) => g.problemId))] } },
      select: { id: true, platform: true, temperature: true },
    });
    const byId = new Map(problems.map((p) => [p.id, p]));
    const solves = groups.flatMap((g) => {
      const problem = byId.get(g.problemId);
      const solvedAt = g._min.createdAt;
      if (!problem || !solvedAt) return [];
      return [
        {
          userId: g.userId,
          problemId: g.problemId,
          platform: problem.platform,
          temperature: problem.temperature,
          solvedAt,
        },
      ];
    });
    return buildRanking(solves, period, now);
  }

  async list(query: RankingListQuery): Promise<Paginated<RankingItemResponse>> {
    const entries = await this.entries(query.period);
    const page = entries.slice(query.skip, query.skip + query.take);
    const users = page.length
      ? await this.prisma.user.findMany({
          where: { id: { in: page.map((e) => e.userId) } },
          select: { id: true, name: true, picture: true },
        })
      : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    const items = page.flatMap((entry) => {
      const user = byId.get(entry.userId);
      return user ? [RankingItemResponse.from(entry, user)] : [];
    });
    return Paginated.of(items, query, entries.length);
  }

  async me(
    user: Pick<User, 'id' | 'name' | 'picture'>,
    period: RankingPeriod,
  ): Promise<MyRankingResponse> {
    const entries = await this.entries(period);
    const mine = entries.find((e) => e.userId === user.id);
    const res = new MyRankingResponse();
    res.rankedUsers = entries.length;
    const publicUser: RankingUserResponse = {
      id: user.id,
      name: user.name,
      picture: user.picture,
    };
    res.item = mine ? RankingItemResponse.from(mine, publicUser) : null;
    return res;
  }
}
