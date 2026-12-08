import { Injectable } from '@nestjs/common';
import { Paginated } from '@/common/pagination/paginated.js';
import { kstDay } from '@/common/utils/kst-date.js';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { AttemptDraft } from '@/lib/prisma/generated/client.js';
import type { MyStatus } from '@/module/api/problems/dto/problem-list.query.js';
import type { MyProblemsQuery } from './dto/my-problems.query.js';
import type { MyStatsQuery } from './dto/my-stats.query.js';
import type { AttemptWithAnalysis } from '@/module/api/problems/problem.mapper.js';
import { TagLevelsService } from '@/module/api/tag-levels/tag-levels.service.js';
import { computeMyStats } from './my-stats.calc.js';
import { MyProblemItemResponse } from './type/my-problem.response.type.js';
import type { MyStatsResponse } from './type/my-stats.response.type.js';

/** problems.service.ts 의 TAGS 와 같다 (그 파일을 건드리지 않으려고 따로 둔다) */
const TAGS = {
  include: { tag: true },
  orderBy: { tag: { slug: 'asc' } },
} as const;

interface ProblemAggregate {
  problemId: string;
  attemptCount: number;
  firstAttemptedAt: Date;
  lastAttemptedAt: Date;
  firstSolvedAt: Date | null;
  lastSolvedAt: Date | null;
}

/** 목록 한 줄: 완료 기록 집계와 진행 중 풀이 중 하나 이상이 있다 */
interface Entry {
  problemId: string;
  agg: ProblemAggregate | null;
  draft: AttemptDraft | null;
  status: Exclude<MyStatus, 'unsolved'>;
  /** 최근 활동: 마지막 완료 기록과 진행 중 풀이 저장 중 늦은 쪽 */
  activityAt: Date;
}

function toEntries(aggregates: ProblemAggregate[], drafts: AttemptDraft[]) {
  const draftByProblem = new Map(drafts.map((d) => [d.problemId, d]));
  const entries: Entry[] = aggregates.map((agg) => {
    const draft = draftByProblem.get(agg.problemId) ?? null;
    draftByProblem.delete(agg.problemId);
    return {
      problemId: agg.problemId,
      agg,
      draft,
      status:
        agg.firstSolvedAt !== null
          ? 'solved'
          : draft
            ? 'in_progress'
            : 'failed',
      activityAt:
        draft && draft.updatedAt > agg.lastAttemptedAt
          ? draft.updatedAt
          : agg.lastAttemptedAt,
    };
  });
  // 진행 중 풀이만 있는 문제
  for (const draft of draftByProblem.values()) {
    entries.push({
      problemId: draft.problemId,
      agg: null,
      draft,
      status: 'in_progress',
      activityAt: draft.updatedAt,
    });
  }
  return entries;
}

/** null 은 뒤로 가는 내림차순 비교 */
const byDateDesc = (a: Date | null, b: Date | null): number =>
  (b?.getTime() ?? -Infinity) - (a?.getTime() ?? -Infinity);

/**
 * 내 풀이 기록 목록·통계.
 * 한 사용자의 시도 문제 수만큼 메모리에서 계산한다. 문제가 수만 개가 되면 SQL 로 옮긴다.
 */
@Injectable()
export class MyRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tagLevels: TagLevelsService,
  ) {}

  /**
   * 완료 기록이나 진행 중 풀이가 있는 문제.
   * 상태 우선순위 solved > in_progress > failed. 최근 활동(완료 기록·진행 중 저장 중 늦은 쪽) 순.
   */
  async listProblems(
    userId: string,
    query: MyProblemsQuery,
  ): Promise<Paginated<MyProblemItemResponse>> {
    const [aggregates, drafts] = await Promise.all([
      this.aggregate(userId),
      this.prisma.attemptDraft.findMany({ where: { userId } }),
    ]);
    const entries = toEntries(aggregates, drafts);

    const filtered = query.status
      ? entries.filter((e) => e.status === query.status)
      : entries;
    filtered.sort((a, b) => {
      const bySolved =
        query.sort === 'firstSolvedAt'
          ? byDateDesc(
              a.agg?.firstSolvedAt ?? null,
              b.agg?.firstSolvedAt ?? null,
            )
          : 0;
      return (
        bySolved ||
        byDateDesc(a.activityAt, b.activityAt) ||
        (a.problemId < b.problemId ? 1 : -1)
      );
    });

    const total = filtered.length;
    const page = filtered.slice(query.skip, query.skip + query.take);
    if (page.length === 0) return Paginated.of([], query, total);

    const ids = page.map((e) => e.problemId);
    const [problems, summaries] = await this.prisma.$transaction([
      this.prisma.problem.findMany({
        where: { id: { in: ids } },
        include: {
          tags: TAGS,
          temperatureVotes: { where: { userId }, select: { vote: true } },
        },
      }),
      this.prisma.attempt.findMany({
        where: { userId, problemId: { in: ids } },
        select: { id: true, problemId: true, result: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    ]);

    const attemptsByProblem = new Map<string, typeof summaries>();
    for (const s of summaries) {
      const list = attemptsByProblem.get(s.problemId) ?? [];
      list.push(s);
      attemptsByProblem.set(s.problemId, list);
    }
    // 대표 기록: 통과 중 최신, 없으면 최신 시도 (summaries 는 최신순). 진행 중만 있으면 없음
    const representativeIds = ids.map((id) => {
      const list = attemptsByProblem.get(id) ?? [];
      return (list.find((a) => a.result === 'solved') ?? list[0])?.id ?? null;
    });
    const withRecord = representativeIds.filter((id): id is string => !!id);
    const full =
      withRecord.length === 0
        ? []
        : await this.prisma.attempt.findMany({
            where: { id: { in: withRecord } },
            include: { aiAnalysis: true },
          });
    const fullById = new Map<string, AttemptWithAnalysis>(
      full.map((a) => [a.id, a]),
    );
    const problemById = new Map(problems.map((p) => [p.id, p]));

    // 응답 순서는 메모리에서 정한 페이지 순서
    const items = page.map((entry, i) => {
      const problem = problemById.get(entry.problemId)!;
      const representativeId = representativeIds[i];
      return MyProblemItemResponse.from(
        problem,
        attemptsByProblem.get(entry.problemId) ?? [],
        problem.temperatureVotes[0]?.vote ?? null,
        entry.agg,
        representativeId ? fullById.get(representativeId)! : null,
        entry.draft,
      );
    });
    return Paginated.of(items, query, total);
  }

  /** now: 오늘(KST)을 정하는 시각. 테스트에서 고정한다 */
  async stats(
    userId: string,
    query: MyStatsQuery,
    now = new Date(),
  ): Promise<MyStatsResponse> {
    const [solvedGroups, attempted, totalProblems, tags] =
      await this.prisma.$transaction([
        this.prisma.attempt.groupBy({
          by: ['problemId'],
          where: { userId, result: 'solved' },
          _min: { createdAt: true },
          _max: { createdAt: true },
          orderBy: { problemId: 'asc' },
        }),
        this.prisma.problem.count({
          where: { attempts: { some: { userId } } },
        }),
        this.prisma.problem.count(),
        this.prisma.tag.findMany({
          select: {
            slug: true,
            name: true,
            _count: { select: { problems: true } },
          },
          orderBy: [{ name: 'asc' }, { slug: 'asc' }],
        }),
      ]);

    const problems =
      solvedGroups.length === 0
        ? []
        : await this.prisma.problem.findMany({
            where: { id: { in: solvedGroups.map((g) => g.problemId) } },
            select: {
              id: true,
              platform: true,
              temperature: true,
              tags: { select: { tag: { select: { slug: true } } } },
            },
          });
    const problemById = new Map(problems.map((p) => [p.id, p]));

    const solved = solvedGroups.flatMap((g) => {
      const problem = problemById.get(g.problemId);
      const min = (g._min as { createdAt: Date | null }).createdAt;
      const max = (g._max as { createdAt: Date | null }).createdAt;
      if (!problem || !min || !max) return [];
      return [
        {
          problemId: problem.id,
          platform: problem.platform,
          temperature: problem.temperature,
          tagSlugs: problem.tags.map((t) => t.tag.slug),
          firstSolvedAt: min,
          lastSolvedAt: max,
        },
      ];
    });

    const stats = computeMyStats(
      {
        solved,
        attempted,
        totalProblems,
        tags: tags.map((t) => ({
          slug: t.slug,
          name: t.name,
          problemCount: t._count.problems,
        })),
      },
      { today: kstDay(now), heatmapWeeks: query.heatmapWeeks },
    );
    const [level, inProgress] = await Promise.all([
      // 전체 숙련도: 태그별 숙련도와 같은 저장 상태(ALL)에서 계산
      this.tagLevels.overall(userId, now),
      // 시도중: 통과 없이 진행 중 풀이가 있는 문제
      this.prisma.attemptDraft.count({
        where: {
          userId,
          problem: { attempts: { none: { userId, result: 'solved' } } },
        },
      }),
    ]);
    return { ...stats, inProgress, level };
  }

  /** 문제별 { 시도 수, 첫·마지막 시도, 첫·마지막 통과 } */
  private async aggregate(userId: string): Promise<ProblemAggregate[]> {
    const [all, solved] = await this.prisma.$transaction([
      this.prisma.attempt.groupBy({
        by: ['problemId'],
        where: { userId },
        _count: { _all: true },
        _min: { createdAt: true },
        _max: { createdAt: true },
        orderBy: { problemId: 'asc' },
      }),
      this.prisma.attempt.groupBy({
        by: ['problemId'],
        where: { userId, result: 'solved' },
        _min: { createdAt: true },
        _max: { createdAt: true },
        orderBy: { problemId: 'asc' },
      }),
    ]);
    const solvedById = new Map(solved.map((g) => [g.problemId, g]));
    return all.map((g) => {
      const s = solvedById.get(g.problemId);
      return {
        problemId: g.problemId,
        attemptCount: (g._count as { _all: number })._all,
        firstAttemptedAt: (g._min as { createdAt: Date }).createdAt,
        lastAttemptedAt: (g._max as { createdAt: Date }).createdAt,
        firstSolvedAt: s ? (s._min as { createdAt: Date }).createdAt : null,
        lastSolvedAt: s ? (s._max as { createdAt: Date }).createdAt : null,
      };
    });
  }
}
