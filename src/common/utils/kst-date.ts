/** 한국은 서머타임이 없어서 고정 +9시간으로 계산한다 */
const KST_OFFSET_MS = 9 * 3600_000;
const DAY_MS = 86_400_000;

/** 시각의 KST 날짜. 예: "2026-12-07" */
export function kstDay(date: Date): string {
  return new Date(date.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 시각의 KST 월. 예: "2026-12" */
export function kstMonth(date: Date): string {
  return kstDay(date).slice(0, 7);
}

/** YYYY-MM-DD 에 n일을 더한다 (음수면 뺀다). 월·연 경계를 넘는다 */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * DAY_MS)
    .toISOString()
    .slice(0, 10);
}
