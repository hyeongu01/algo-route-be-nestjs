import type { IncomingHttpHeaders } from 'node:http';

/**
 * CMS 세션 쿠키. 사용자 세션(__Host-sid)과 따로 쓴다.
 * SameSite=Strict: CMS 는 우리 프론트에서만 쓰므로 다른 사이트에서 시작한 요청에는 보내지 않는다.
 */
export const CMS_SESSION_COOKIE = '__Host-cms_sid';

/** 라이브러리 OIDC 진행 상태 쿠키. CMS 콜백이 예외로 끝나면 직접 지운다 */
const OIDC_TX_COOKIE = '__Host-oidc_tx';

export function serializeCookie(
  name: string,
  value: string,
  maxAgeSeconds: number,
  sameSite: 'Strict' | 'Lax' = 'Strict',
): string {
  return `${name}=${value}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=${sameSite}`;
}

export const cmsSessionCookie = (token: string, maxAgeMs: number) =>
  serializeCookie(CMS_SESSION_COOKIE, token, Math.floor(maxAgeMs / 1000));

export const clearCmsSessionCookie = () =>
  serializeCookie(CMS_SESSION_COOKIE, '', 0);

export const clearOidcTxCookie = () =>
  serializeCookie(OIDC_TX_COOKIE, '', 0, 'Lax');

/** Cookie 헤더에서 이름이 같은 첫 쿠키 */
export function readCookie(
  headers: IncomingHttpHeaders,
  name: string,
): string | undefined {
  for (const part of (headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) {
      return part.slice(at + 1).trim();
    }
  }
  return undefined;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * 다른 origin 에서 보낸 쓰기 요청(POST 등)인지. SameSite=Strict 위에 한 겹 더 막는다.
 * Origin 이 없으면(브라우저가 아닌 도구) 막지 않는다: 쿠키를 가진 쪽만 보낼 수 있다.
 */
export function isCrossOriginWrite(
  method: string,
  headers: IncomingHttpHeaders,
  trustedOrigins: readonly string[],
): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return false;
  if (headers['sec-fetch-site'] === 'cross-site') return true;
  const origin = headers.origin;
  return origin !== undefined && !trustedOrigins.includes(origin);
}
