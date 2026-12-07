import { addDays } from '@/common/utils/kst-date.js';

/** days: 푼 날(YYYY-MM-DD, KST) 모음. today 에 없으면 어제부터 센다 */
export function streakOf(days: ReadonlySet<string>, today: string): number {
  let cursor = days.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (days.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

/** solveDays: 문제마다 첫 통과 날짜 하나씩. [today-(n-1), today] 안의 개수 */
export function countInLastDays(
  solveDays: Iterable<string>,
  today: string,
  n = 7,
): number {
  const from = addDays(today, -(n - 1));
  let count = 0;
  // YYYY-MM-DD 는 문자열 비교가 날짜 순서와 같다
  for (const day of solveDays) if (day >= from && day <= today) count += 1;
  return count;
}
