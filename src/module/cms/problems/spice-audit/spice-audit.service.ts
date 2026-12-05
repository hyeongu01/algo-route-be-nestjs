import { Injectable } from '@nestjs/common';
import { Paginated } from '@/common/pagination/paginated.js';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { SpiceAuditQuery } from './spice-audit.query.js';
import type { SpiceAuditItemResponse } from './spice-audit.response.type.js';
import {
  judgeSpice,
  VERDICT_ORDER,
  type SpiceVoteCounts,
} from './spice-judge.js';

@Injectable()
export class SpiceAuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 모든 문제의 투표를 모아 판정한다. 판정이 계산값이라 거르기·정렬·페이지 나누기를 메모리에서 한다.
   * (문제 수천 개까지는 충분하다. 더 많아지면 SQL 로 옮긴다)
   */
  async list(
    query: SpiceAuditQuery,
  ): Promise<Paginated<SpiceAuditItemResponse>> {
    const [problems, groups] = await this.prisma.$transaction([
      this.prisma.problem.findMany({
        select: {
          id: true,
          platform: true,
          externalId: true,
          title: true,
          spice: true,
        },
      }),
      this.prisma.spiceVote.groupBy({
        by: ['problemId', 'vote'],
        orderBy: { problemId: 'asc' },
        _count: { _all: true },
      }),
    ]);

    const counts = new Map<string, SpiceVoteCounts>();
    for (const group of groups) {
      const c = counts.get(group.problemId) ?? {
        easier: 0,
        fit: 0,
        harder: 0,
        total: 0,
      };
      const n = (group._count as { _all: number })._all;
      c[group.vote] += n;
      c.total += n;
      counts.set(group.problemId, c);
    }

    const items: SpiceAuditItemResponse[] = problems
      .map((problem) => {
        const votes = counts.get(problem.id) ?? {
          easier: 0,
          fit: 0,
          harder: 0,
          total: 0,
        };
        return { ...problem, votes, ...judgeSpice(votes, problem.spice) };
      })
      .filter((item) => !query.verdict || item.verdict === query.verdict)
      // 조정이 필요한 것 먼저, 그 안에서 쏠림이 큰 순
      .sort(
        (a, b) =>
          VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict] ||
          Math.abs(b.skew) - Math.abs(a.skew) ||
          b.votes.total - a.votes.total ||
          a.title.localeCompare(b.title) ||
          a.id.localeCompare(b.id),
      );

    return Paginated.of(
      items.slice(query.skip, query.skip + query.take),
      query,
      items.length,
    );
  }
}
