import { DateResponse } from './date.response.type.js';

describe('DateResponse', () => {
  it('utc 는 epoch 밀리초, formatted 는 KST 년-월-일 시:분:초', () => {
    const date = new Date('2026-12-05T12:30:05.123Z');

    expect(DateResponse.from(date)).toEqual({
      utc: 1796473805123,
      formatted: '2026-12-05 21:30:05',
    });
  });

  it('KST 로 날짜가 넘어가는 시각과 자정을 00시로 표시한다', () => {
    expect(DateResponse.from(new Date('2026-12-31T15:00:00Z')).formatted).toBe(
      '2027-01-01 00:00:00',
    );
  });
});
