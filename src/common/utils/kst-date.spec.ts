import { addDays, kstDay, kstMonth } from './kst-date.js';

describe('kstDay', () => {
  it('UTC 14:59 는 같은 날, 15:00 는 다음 날 (KST 자정)', () => {
    expect(kstDay(new Date('2026-12-06T14:59:59.999Z'))).toBe('2026-12-06');
    expect(kstDay(new Date('2026-12-06T15:00:00Z'))).toBe('2026-12-07');
  });

  it('12/31 15:00Z 는 다음 해 1/1', () => {
    expect(kstDay(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
  });
});

describe('kstMonth', () => {
  it('KST 기준 월', () => {
    expect(kstMonth(new Date('2026-11-30T15:00:00Z'))).toBe('2026-12');
    expect(kstMonth(new Date('2026-11-30T14:59:00Z'))).toBe('2026-11');
  });
});

describe('addDays', () => {
  it.each([
    ['2026-12-07', -6, '2026-12-01'],
    ['2026-12-01', -1, '2026-11-30'],
    ['2026-03-01', -1, '2026-02-28'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2026-12-07', 0, '2026-12-07'],
  ])('%s + %i = %s', (day, n, expected) => {
    expect(addDays(day, n)).toBe(expected);
  });
});
