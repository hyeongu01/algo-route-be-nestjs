import { addDays, kstDay } from '@/common/utils/kst-date.js';
import { pointsOf } from '@/lib/problem/score.js';
import { streakOf } from '@/lib/problem/solve-days.js';
import { Platform } from '@/lib/prisma/generated/enums.js';
import type { RankingPeriod } from './dto/ranking.query.js';

/** 사용자·문제별 첫 성공 1건 */
export interface FirstSolve {
  userId: string;
  problemId: string;
  platform: Platform;
  temperature: number;
  solvedAt: Date;
}

export interface RankingEntry {
  userId: string;
  rank: number;
  solved: number;
  score: number;
  weeklySolved: number;
  weeklyScore: number;
  streak: number;
  platforms: Platform[];
  /** 그 기간에 마지막으로 점수를 얻은 시각 */
  reachedAt: Date;
}

const PLATFORM_ORDER = Object.values(Platform);

/**
 * 첫 성공 목록 → 기간별 랭킹 (경쟁 순위). 전체를 정렬해 순위를 매긴다.
 * weekly 는 now 기준 KST 오늘 포함 7일.
 */
export function buildRanking(
  solves: FirstSolve[],
  period: RankingPeriod,
  now: Date,
): RankingEntry[] {
  const today = kstDay(now);
  const weekFrom = addDays(today, -6);
  const byUser = new Map<string, FirstSolve[]>();
  for (const s of solves) {
    const list = byUser.get(s.userId);
    if (list) list.push(s);
    else byUser.set(s.userId, [s]);
  }

  const entries: Omit<RankingEntry, 'rank'>[] = [];
  for (const [userId, list] of byUser) {
    const days = new Set<string>();
    const platforms = new Set<Platform>();
    let score = 0;
    let weeklySolved = 0;
    let weeklyScore = 0;
    let latestAll = 0;
    let latestWeek = 0;
    for (const s of list) {
      const day = kstDay(s.solvedAt);
      const points = pointsOf(s.temperature);
      const t = s.solvedAt.getTime();
      days.add(day);
      platforms.add(s.platform);
      score += points;
      latestAll = Math.max(latestAll, t);
      if (day >= weekFrom && day <= today) {
        weeklySolved += 1;
        weeklyScore += points;
        latestWeek = Math.max(latestWeek, t);
      }
    }
    if (period === 'weekly' && weeklySolved === 0) continue;
    entries.push({
      userId,
      solved: list.length,
      score,
      weeklySolved,
      weeklyScore,
      streak: streakOf(days, today),
      platforms: PLATFORM_ORDER.filter((p) => platforms.has(p)),
      reachedAt: new Date(period === 'weekly' ? latestWeek : latestAll),
    });
  }

  const key = (e: Omit<RankingEntry, 'rank'>): [number, number] =>
    period === 'weekly' ? [e.weeklyScore, e.weeklySolved] : [e.score, e.solved];
  entries.sort((a, b) => {
    const [as, an] = key(a);
    const [bs, bn] = key(b);
    return (
      bs - as ||
      bn - an ||
      a.reachedAt.getTime() - b.reachedAt.getTime() ||
      (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0)
    );
  });

  let prev: [number, number] | null = null;
  let prevRank = 0;
  return entries.map((e, i) => {
    const k = key(e);
    const rank =
      prev && prev[0] === k[0] && prev[1] === k[1] ? prevRank : i + 1;
    prev = k;
    prevRank = rank;
    return { ...e, rank };
  });
}
