/** 온보딩 답변("쉬워요/쉽지 않아요")으로 초기 온도를 추정한다 (순수 함수). 프론트 initial-temperature.ts 와 같은 규칙 */

/** 컷오프를 옮겨 보는 간격. 체감 투표 폭(TEMPERATURE_STEP)과 값은 같지만, 투표 폭이 바뀌어도 추정 결과가 바뀌지 않게 따로 둔다 */
export const CUTOFF_STEP = 10;
/** 추정 결과 범위. 양 끝(0, 100)으로 단정하지 않는다 */
export const ESTIMATE_MIN = 10;
export const ESTIMATE_MAX = 90;
/** 답변이 없을 때의 값 */
const FALLBACK = 30;

export interface EstimateAnswer {
  /** 답한 문제의 온도 0~100 */
  temperature: number;
  /** true: 쉬워요, false: 쉽지 않아요 */
  easy: boolean;
}

/**
 * 컷오프 c(0~100, CUTOFF_STEP 간격)를 가정한다: 온도 <= c 는 쉽고 > c 는 쉽지 않다.
 * 답과 어긋나는 문제 수가 가장 적은 c 들의 평균을 쓰고(일관되지 않은 답에도 안정적), 결과는 10~90 으로 자른다.
 */
export function estimateTemperature(answers: EstimateAnswer[]): number {
  if (answers.length === 0) return FALLBACK;
  let best = Infinity;
  let cuts: number[] = [];
  for (let c = 0; c <= 100; c += CUTOFF_STEP) {
    const miss = answers.filter((a) => a.easy !== a.temperature <= c).length;
    if (miss < best) {
      best = miss;
      cuts = [c];
    } else if (miss === best) {
      cuts.push(c);
    }
  }
  const cut = cuts.reduce((a, b) => a + b, 0) / cuts.length;
  return Math.min(ESTIMATE_MAX, Math.max(ESTIMATE_MIN, Math.round(cut)));
}
