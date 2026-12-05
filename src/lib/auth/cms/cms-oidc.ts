import type { OidcProfile, OidcRequest } from '@nestjs/authentication';

/**
 * CMS 로그인에 쓰는 OIDC 제공자 이름. 사용자 로그인(google)과 같은 Google 클라이언트지만 이름을 나눠,
 * 이 이름으로 들어온 로그인은 사용자를 만들거나 사용자 세션을 주지 않는다 (OidcAccountLinker 가 가로챈다).
 */
export const CMS_OIDC_PROVIDER = 'cms-google';

/** OidcService 에 넘기는 요청에 붙이는 표시. callbackUrl 이 이걸 보고 CMS 콜백 주소를 고른다 */
export const CMS_OIDC_REQUEST = Symbol('cms-oidc-request');

export type CmsOidcRequest = OidcRequest & { [CMS_OIDC_REQUEST]: true };

export const isCmsOidcRequest = (request: OidcRequest): boolean =>
  CMS_OIDC_REQUEST in request;

/** CMS 콜백 경로 (Google Console 에 {APP_URL}/cms/v1/auth/oidc/google/callback 으로 등록) */
export const CMS_OIDC_CALLBACK_PATH = '/cms/v1/auth/oidc/google/callback';

/**
 * Google 이 확인해 준 CMS 로그인 프로필. OidcAccountLinker 가 던지고 CmsAuthService 가 받는다.
 * 라이브러리는 resolver 가 사용자를 돌려주면 사용자 세션을 만들기 때문에,
 * 그 전에 예외로 빠져나와 사용자·사용자 세션을 만들지 않는다.
 */
export class CmsAdminIdentified extends Error {
  constructor(readonly profile: OidcProfile) {
    super('CMS 로그인 프로필 확인됨');
  }
}
