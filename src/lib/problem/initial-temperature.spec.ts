import { estimateTemperature } from './initial-temperature.js';

const a = (temperature: number, easy: boolean) => ({ temperature, easy });

describe('estimateTemperature', () => {
  it('답변이 없으면 30', () => {
    expect(estimateTemperature([])).toBe(30);
  });

  it('전부 쉬우면 90 으로 자른다', () => {
    expect(estimateTemperature([a(10, true), a(50, true), a(90, true)])).toBe(
      90,
    );
  });

  it('전부 어려우면 10 으로 자른다', () => {
    expect(
      estimateTemperature([a(10, false), a(50, false), a(90, false)]),
    ).toBe(10);
  });

  it('어긋남이 없는 컷오프들의 평균 (c=30,40 -> 35)', () => {
    expect(
      estimateTemperature([
        a(10, true),
        a(30, true),
        a(50, false),
        a(70, false),
      ]),
    ).toBe(35);
  });

  it('일관되지 않은 답은 어긋남이 최소인 컷오프들의 평균', () => {
    // 10 어려움, 30 쉬움: miss 1 인 컷오프는 0, 30, 40, ..., 100 (10, 20 은 miss 2) -> 평균 57.8 -> 58
    expect(estimateTemperature([a(10, false), a(30, true)])).toBe(58);
  });

  it('온도 <= 컷오프는 쉬움으로 센다 (경계)', () => {
    // c=50 에서 50 은 쉬움. 쉬움(50), 어려움(60) -> c=50 만 miss 0
    expect(estimateTemperature([a(50, true), a(60, false)])).toBe(50);
  });
});
