import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * TOTP (RFC 6238, HMAC-SHA1, 6자리, 30초). Google Authenticator, Microsoft Authenticator 등
 * 모든 인증 앱이 이 설정을 지원한다.
 */
const PERIOD_SECONDS = 30;
const DIGITS = 6;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** RFC 4648 base32 (패딩·공백 무시). 잘못된 문자면 예외 */
export function base32Decode(input: string): Buffer {
  const clean = input.replace(/\s|=+$/g, '').toUpperCase();
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error('base32 가 아닌 문자');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** HOTP (RFC 4226) */
export function hotp(key: Buffer, counter: number, digits = DIGITS): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hash = createHmac('sha1', key).update(message).digest();
  const offset = hash[hash.length - 1] & 0x0f;
  const binary = hash.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** digits).padStart(digits, '0');
}

export function totpStep(nowMs: number): number {
  return Math.floor(nowMs / 1000 / PERIOD_SECONDS);
}

/**
 * 코드가 맞으면 맞은 시간 단계(step)를, 아니면 null.
 * 시계 차이를 고려해 앞뒤 window 단계까지 받는다 (기본 ±30초).
 * 같은 단계를 두 번 쓰지 못하게 막는 것은 호출하는 쪽이 한다.
 */
export function matchTotp(
  key: Buffer,
  code: string,
  nowMs: number,
  window = 1,
): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = totpStep(nowMs);
  let matched: number | null = null;
  // 맞는 단계를 찾아도 끝까지 돈다 (응답 시간으로 정보를 흘리지 않도록)
  for (let step = current - window; step <= current + window; step++) {
    const expected = Buffer.from(hotp(key, step));
    if (timingSafeEqual(expected, Buffer.from(code))) matched = step;
  }
  return matched;
}
