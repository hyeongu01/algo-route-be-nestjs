import { bandOf, pointsOf, scoreOf } from './score.js';

describe('bandOf', () => {
  it.each([
    [0, 1],
    [19, 1],
    [20, 2],
    [39, 2],
    [40, 3],
    [59, 3],
    [60, 4],
    [79, 4],
    [80, 5],
    [100, 5],
  ])('%i° → 구간 %i', (t, band) => {
    expect(bandOf(t)).toBe(band);
  });

  it('범위 밖은 자르고 소수는 반올림', () => {
    expect(bandOf(-5)).toBe(1);
    expect(bandOf(130)).toBe(5);
    expect(bandOf(19.6)).toBe(2);
  });
});

describe('점수', () => {
  it('구간별 1·2·3·5·6점', () => {
    expect([10, 30, 50, 70, 90].map(pointsOf)).toEqual([1, 2, 3, 5, 6]);
  });

  it('scoreOf 는 합', () => {
    expect(scoreOf([10, 90, 70])).toBe(1 + 6 + 5);
    expect(scoreOf([])).toBe(0);
  });
});
