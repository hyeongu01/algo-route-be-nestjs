import { TEMPERATURE_MAX, TEMPERATURE_MIN } from './temperature.js';

/** 온도 구간 (20° 단위). 1: 0~19°, 2: 20~39°, 3: 40~59°, 4: 60~79°, 5: 80~100° */
export type TemperatureBand = 1 | 2 | 3 | 4 | 5;

export const TEMPERATURE_BANDS: readonly TemperatureBand[] = [1, 2, 3, 4, 5];

/** 구간별 점수 */
export const BAND_POINTS: Readonly<Record<TemperatureBand, number>> = {
  1: 1,
  2: 2,
  3: 3,
  4: 5,
  5: 6,
};

/** 온도 → 구간. 범위 밖·소수는 0~100 으로 자르고 반올림한 뒤 계산 */
export function bandOf(temperature: number): TemperatureBand {
  const t = Math.round(
    Math.min(TEMPERATURE_MAX, Math.max(TEMPERATURE_MIN, temperature)),
  );
  return Math.min(5, Math.floor(t / 20) + 1) as TemperatureBand;
}

/** 푼 문제 하나의 점수 */
export function pointsOf(temperature: number): number {
  return BAND_POINTS[bandOf(temperature)];
}

/** 푼 문제들(문제당 한 번)의 온도 → 총점 */
export function scoreOf(temperatures: Iterable<number>): number {
  let sum = 0;
  for (const t of temperatures) sum += pointsOf(t);
  return sum;
}
