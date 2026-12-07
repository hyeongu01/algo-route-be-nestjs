import { countInLastDays, streakOf } from './solve-days.js';

describe('streakOf', () => {
  const today = '2026-12-07';

  it('오늘 포함 3일 연속', () => {
    expect(streakOf(new Set(['2026-12-05', '2026-12-06', today]), today)).toBe(
      3,
    );
  });

  it('오늘이 없으면 어제부터', () => {
    expect(streakOf(new Set(['2026-12-05', '2026-12-06']), today)).toBe(2);
  });

  it('오늘·어제 모두 없으면 0', () => {
    expect(streakOf(new Set(['2026-12-05']), today)).toBe(0);
    expect(streakOf(new Set(), today)).toBe(0);
  });

  it('빈 날에서 끊긴다', () => {
    expect(streakOf(new Set([today, '2026-12-05']), today)).toBe(1);
  });

  it('월 경계를 넘는다', () => {
    const days = new Set(['2026-11-30', '2026-12-01', '2026-12-02']);
    expect(streakOf(days, '2026-12-02')).toBe(3);
  });
});

describe('countInLastDays', () => {
  const today = '2026-12-07';

  it('6일 전은 포함, 7일 전은 제외', () => {
    expect(countInLastDays(['2026-12-01', '2026-11-30'], today)).toBe(1);
  });

  it('미래 날짜는 제외, 같은 날 여러 개는 각각 센다', () => {
    expect(countInLastDays([today, today, '2026-12-08'], today)).toBe(2);
  });
});
