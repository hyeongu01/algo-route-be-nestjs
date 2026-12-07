import {
  judgeTemperature,
  MIN_VOTES,
  SKEW_THRESHOLD,
} from './temperature-judge.js';

const votes = (easier: number, fit: number, harder: number) => ({
  easier,
  fit,
  harder,
  total: easier + fit + harder,
});

describe('judgeTemperature', () => {
  it('기준값은 이슈의 값 (10표, ±0.3)', () => {
    expect(MIN_VOTES).toBe(10);
    expect(SKEW_THRESHOLD).toBe(0.3);
  });

  it('투표가 없으면 skew 0, insufficient', () => {
    expect(judgeTemperature(votes(0, 0, 0), 50)).toEqual({
      skew: 0,
      verdict: 'insufficient',
      suggestedTemperature: null,
    });
  });

  it('10표 미만이면 쏠려도 insufficient', () => {
    expect(judgeTemperature(votes(0, 0, 9), 50).verdict).toBe('insufficient');
    expect(judgeTemperature(votes(0, 0, 10), 50).verdict).toBe('raise');
  });

  it('skew 가 정확히 +0.3 이면 raise (경계 포함), 10도 올려 제안', () => {
    // (10 - 4) / 20 = 0.3
    expect(judgeTemperature(votes(4, 6, 10), 50)).toEqual({
      skew: 0.3,
      verdict: 'raise',
      suggestedTemperature: 60,
    });
  });

  it('skew 가 0.3 보다 조금 작으면 ok', () => {
    // (9 - 4) / 20 = 0.25
    expect(judgeTemperature(votes(4, 7, 9), 50).verdict).toBe('ok');
  });

  it('skew 가 정확히 -0.3 이면 lower, 10도 내려 제안', () => {
    expect(judgeTemperature(votes(10, 6, 4), 50)).toEqual({
      skew: -0.3,
      verdict: 'lower',
      suggestedTemperature: 40,
    });
  });

  it('제안 온도는 0~100 을 넘지 않는다', () => {
    expect(judgeTemperature(votes(0, 0, 10), 95).suggestedTemperature).toBe(
      100,
    );
    expect(judgeTemperature(votes(10, 0, 0), 5).suggestedTemperature).toBe(0);
  });

  it('ok 와 insufficient 는 제안이 없다', () => {
    expect(judgeTemperature(votes(3, 4, 3), 50)).toMatchObject({
      verdict: 'ok',
      suggestedTemperature: null,
    });
  });
});
