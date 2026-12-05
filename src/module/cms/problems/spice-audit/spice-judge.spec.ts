import { judgeSpice, MIN_VOTES, SKEW_THRESHOLD } from './spice-judge.js';

const votes = (easier: number, fit: number, harder: number) => ({
  easier,
  fit,
  harder,
  total: easier + fit + harder,
});

describe('judgeSpice', () => {
  it('기준값은 이슈의 값 (10표, ±0.3)', () => {
    expect(MIN_VOTES).toBe(10);
    expect(SKEW_THRESHOLD).toBe(0.3);
  });

  it('투표가 없으면 skew 0, insufficient', () => {
    expect(judgeSpice(votes(0, 0, 0), 3)).toEqual({
      skew: 0,
      verdict: 'insufficient',
      suggestedSpice: null,
    });
  });

  it('10표 미만이면 쏠려도 insufficient', () => {
    expect(judgeSpice(votes(0, 0, 9), 3).verdict).toBe('insufficient');
    expect(judgeSpice(votes(0, 0, 10), 3).verdict).toBe('raise');
  });

  it('skew 가 정확히 +0.3 이면 raise (경계 포함), 한 단계 위를 제안', () => {
    // (10 - 4) / 20 = 0.3
    expect(judgeSpice(votes(4, 6, 10), 3)).toEqual({
      skew: 0.3,
      verdict: 'raise',
      suggestedSpice: 4,
    });
  });

  it('skew 가 0.3 보다 조금 작으면 ok', () => {
    // (9 - 4) / 20 = 0.25
    expect(judgeSpice(votes(4, 7, 9), 3).verdict).toBe('ok');
  });

  it('skew 가 정확히 -0.3 이면 lower, 한 단계 아래를 제안', () => {
    expect(judgeSpice(votes(10, 6, 4), 3)).toEqual({
      skew: -0.3,
      verdict: 'lower',
      suggestedSpice: 2,
    });
  });

  it('제안 맵기는 1~5 를 넘지 않는다', () => {
    expect(judgeSpice(votes(0, 0, 10), 5).suggestedSpice).toBe(5);
    expect(judgeSpice(votes(10, 0, 0), 1).suggestedSpice).toBe(1);
  });

  it('ok 와 insufficient 는 제안이 없다', () => {
    expect(judgeSpice(votes(3, 4, 3), 3)).toMatchObject({
      verdict: 'ok',
      suggestedSpice: null,
    });
  });
});
