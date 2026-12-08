import { addDays, kstDay, kstMonth } from '@/common/utils/kst-date.js';

/** monthly 에 담는 달 수 (이번 달 포함) */
export const MONTHLY_MONTHS = 6;

/** YYYY-MM 에서 n달 전 (월·연 경계를 넘는다) */
function monthsBefore(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) - n;
  const year = Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, '0')}`;
}
import { DateResponse } from '@/common/type/date.response.type.js';
import type { Platform } from '@/lib/prisma/generated/enums.js';
import { bandOf, scoreOf } from '@/lib/problem/score.js';
import { countInLastDays, streakOf } from '@/lib/problem/solve-days.js';
import type { MyStatsResponse } from './type/my-stats.response.type.js';

/** 푼 문제(통과 시도가 있는 문제) 하나 */
export interface SolvedProblemInput {
  problemId: string;
  platform: Platform;
  /** 지금 온도 */
  temperature: number;
  tagSlugs: string[];
  firstSolvedAt: Date;
  lastSolvedAt: Date;
}

export interface MyStatsInput {
  solved: SolvedProblemInput[];
  attempted: number;
  totalProblems: number;
  /** 표시 순서대로 (서비스가 이름순으로 넘긴다) */
  tags: { slug: string; name: string; problemCount: number }[];
}

const RECENT_COUNT = 10;

const mean = (values: number[]): number =>
  values.reduce((a, b) => a + b, 0) / values.length;

/** 통계 계산. DB 를 모르는 순수 함수 */
export function computeMyStats(
  input: MyStatsInput,
  opts: { today: string; heatmapWeeks: number },
): Omit<MyStatsResponse, 'level' | 'inProgress'> {
  const { today, heatmapWeeks } = opts;
  const { solved } = input;

  // 푼 날 = 문제별 첫 통과 시각의 KST 날짜
  const solveDays = solved.map((p) => kstDay(p.firstSolvedAt));
  const days = new Set(solveDays);

  const byBand = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const byPlatform = { leetcode: 0, programmers: 0 };
  for (const p of solved) {
    byBand[bandOf(p.temperature)] += 1;
    byPlatform[p.platform] += 1;
  }

  const monthlyCounts = new Map<string, number>();
  const dailyCounts = new Map<string, number>();
  const dailyFrom = addDays(today, -(7 * heatmapWeeks - 1));
  solved.forEach((p, i) => {
    const month = kstMonth(p.firstSolvedAt);
    monthlyCounts.set(month, (monthlyCounts.get(month) ?? 0) + 1);
    const day = solveDays[i];
    if (day >= dailyFrom && day <= today) {
      dailyCounts.set(day, (dailyCounts.get(day) ?? 0) + 1);
    }
  });

  let temperature: MyStatsResponse['temperature'] = null;
  if (solved.length > 0) {
    const recent = [...solved]
      .sort((a, b) => b.firstSolvedAt.getTime() - a.firstSolvedAt.getTime())
      .slice(0, RECENT_COUNT);
    temperature = {
      avg: mean(solved.map((p) => p.temperature)),
      recent: mean(recent.map((p) => p.temperature)),
      recentN: recent.length,
    };
  }

  const solvedByTag = new Map<string, { count: number; last: Date }>();
  for (const p of solved) {
    for (const slug of p.tagSlugs) {
      const cur = solvedByTag.get(slug);
      solvedByTag.set(slug, {
        count: (cur?.count ?? 0) + 1,
        last:
          cur && cur.last.getTime() >= p.lastSolvedAt.getTime()
            ? cur.last
            : p.lastSolvedAt,
      });
    }
  }

  return {
    today,
    solved: solved.length,
    attempted: input.attempted,
    totalProblems: input.totalProblems,
    byBand,
    byPlatform,
    score: scoreOf(solved.map((p) => p.temperature)),
    streak: streakOf(days, today),
    activeDays: days.size,
    weeklySolved: countInLastDays(solveDays, today),
    temperature,
    topics: input.tags.map((tag) => {
      const s = solvedByTag.get(tag.slug);
      const count = s?.count ?? 0;
      return {
        tag: { slug: tag.slug, name: tag.name },
        solved: count,
        unsolved: tag.problemCount - count,
        lastSolvedAt: s ? DateResponse.from(s.last) : null,
      };
    }),
    // 이번 달까지 최근 MONTHLY_MONTHS 달, 오래된 달부터. 푼 문제가 없는 달은 0
    monthly: Array.from({ length: MONTHLY_MONTHS }, (_, i) => {
      const month = monthsBefore(today.slice(0, 7), MONTHLY_MONTHS - 1 - i);
      return { month, count: monthlyCounts.get(month) ?? 0 };
    }),
    daily: [...dailyCounts]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([date, count]) => ({ date, count })),
  };
}
