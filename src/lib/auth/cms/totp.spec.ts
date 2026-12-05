import { base32Decode, hotp, matchTotp, totpStep } from './totp.js';

// RFC 6238 부록 B 의 SHA-1 시험 벡터 (비밀값 "12345678901234567890")
const key = Buffer.from('12345678901234567890');
const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('totp', () => {
  it('base32 를 디코딩한다', () => {
    expect(base32Decode(secret)).toEqual(key);
    expect(base32Decode('gezd gnbv gy3t qojq gezd gnbv gy3t qojq')).toEqual(
      key,
    );
    expect(() => base32Decode('ABC1')).toThrow();
  });

  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1234567890, '89005924'],
    [20000000000, '65353130'],
  ])('RFC 6238 벡터: T=%i → %s', (seconds, code) => {
    expect(hotp(key, totpStep(seconds * 1000), 8)).toBe(code);
  });

  it('현재와 앞뒤 30초의 코드를 받고, 맞은 단계를 돌려준다', () => {
    const now = 1234567890_000;
    const step = totpStep(now);
    expect(matchTotp(key, hotp(key, step), now)).toBe(step);
    expect(matchTotp(key, hotp(key, step - 1), now)).toBe(step - 1);
    expect(matchTotp(key, hotp(key, step + 1), now)).toBe(step + 1);
    expect(matchTotp(key, hotp(key, step - 2), now)).toBeNull();
  });

  it.each(['', '12345', '1234567', 'abcdef', '12 345'])(
    '형식이 틀린 코드 %j 는 거부',
    (code) => {
      expect(matchTotp(key, code, Date.now())).toBeNull();
    },
  );
});
