import { parseOrigins } from './cors.config.js';

describe('parseOrigins', () => {
  it('쉼표로 나누고 공백과 끝의 / 를 지운다', () => {
    expect(parseOrigins(' https://a.com/ ,http://localhost:5173')).toEqual([
      'https://a.com',
      'http://localhost:5173',
    ]);
  });

  it.each([undefined, '', '  ', ',,'])(
    '%j 이면 빈 목록 (모두 허용)',
    (value) => {
      expect(parseOrigins(value)).toEqual([]);
    },
  );
});
