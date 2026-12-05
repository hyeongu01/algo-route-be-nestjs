import { Global, Module } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { AuthenticationModule, google } from '@nestjs/authentication';
import { oauthConfig } from '@/config/namespace/oauth.config.js';
import { authConfig } from '@/config/namespace/auth.config.js';
import { corsConfig } from '@/config/namespace/cors.config.js';
import { OidcAccountLinker } from './oidc-account.linker.js';
import { RedisAuthStore } from './redis-auth.store.js';
import { SessionAuth } from './session.auth.js';
import { ApiAuthGuard } from './guards/api-auth.guard.js';
import { CmsAuthGuard } from './cms/cms-auth.guard.js';
import { CmsAuthService } from './cms/cms-auth.service.js';
import { CmsSessionStore } from './cms/cms-session.store.js';
import {
  CMS_OIDC_CALLBACK_PATH,
  CMS_OIDC_PROVIDER,
  isCmsOidcRequest,
} from './cms/cms-oidc.js';
import './authentication.types.js';

/**
 * 인증 설정. 라이브러리 전역 가드는 끄고, 영역(api/cms/ai)마다 가드를 따로 둔다.
 * - ApiAuthGuard (@ApiAuth()): 사용자 API. 세션 사용자를 request.user 에 넣는다
 * - SessionAuth: 세션 쿠키로 사용자를 불러온다
 * - OidcAccountLinker: Google 계정을 우리 사용자와 연결한다
 * - RedisAuthStore: 세션과 OIDC 로그인 상태를 Redis 에 저장한다
 * - CmsAuthGuard (@CmsAuth()): CMS. 관리자 Google 로그인 + 인증 앱 코드. 세션·쿠키를 사용자와 따로 쓴다
 */
@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      globalGuard: false, // 영역별 가드를 쓴다 (@ApiAuth 등)
      inject: [oauthConfig.KEY, authConfig.KEY, corsConfig.KEY],
      useFactory: (
        oauth: ConfigType<typeof oauthConfig>,
        auth: ConfigType<typeof authConfig>,
        cors: ConfigType<typeof corsConfig>,
      ) => {
        const googleClient = {
          clientId: oauth.google.clientId,
          clientSecret: oauth.google.clientSecret,
        };
        return {
          session: {
            // 이 origin 들에서 보내는 POST 등에도 세션 쿠키를 인정 (그 밖은 CSRF 방어로 무시)
            // CORS_ORIGINS 가 비어 CORS 가 모두 열려 있어도, 쓰기 요청은 FRONTEND_URL 만 믿는다
            trustedOrigins: [...new Set([auth.frontendUrl, ...cors.origins])],
          },
          oidc: {
            // Google Console 에 등록할 리디렉션 URI 두 개 (사용자, CMS).
            // CmsAuthService 가 넘기는 요청이면 CMS 콜백, 아니면 사용자 콜백
            callbackUrl: (request) =>
              isCmsOidcRequest(request)
                ? `${auth.appUrl}${CMS_OIDC_CALLBACK_PATH}`
                : `${auth.appUrl}/api/v1/auth/oidc/:provider/callback`,
            providers: {
              google: google(googleClient),
              // CMS 관리자 로그인. 같은 Google 클라이언트, 사용자를 만들지 않는다 (cms-oidc.ts)
              [CMS_OIDC_PROVIDER]: google(googleClient),
            },
          },
        };
      },
    }),
  ],
  providers: [
    RedisAuthStore,
    SessionAuth,
    OidcAccountLinker,
    ApiAuthGuard,
    CmsSessionStore,
    CmsAuthService,
    CmsAuthGuard,
  ],
  // 영역 가드는 각 기능 모듈의 컨트롤러에서 쓰이므로 전역으로 내보낸다
  exports: [SessionAuth, ApiAuthGuard, CmsAuthService, CmsAuthGuard],
})
@Global()
export class AuthCoreModule {}
