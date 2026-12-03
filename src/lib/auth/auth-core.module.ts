import { Module } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { AuthenticationModule, google } from '@nestjs/authentication';
import { oauthConfig } from '@/config/namespace/oauth.config.js';
import { authConfig } from '@/config/namespace/auth.config.js';
import { OidcAccountLinker } from './oidc-account.linker.js';
import { RedisAuthStore } from './redis-auth.store.js';
import { SessionAuth } from './session.auth.js';
import './authentication.types.js';

/**
 * 인증 설정 (전역 가드 포함: 모든 라우트가 로그인을 요구한다. 공개 라우트는 @Public()).
 * - SessionAuth: 세션 쿠키로 사용자를 불러온다
 * - OidcAccountLinker: Google 계정을 우리 사용자와 연결한다
 * - RedisAuthStore: 세션과 OIDC 로그인 상태를 Redis 에 저장한다
 */
@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      inject: [oauthConfig.KEY, authConfig.KEY],
      useFactory: (
        oauth: ConfigType<typeof oauthConfig>,
        auth: ConfigType<typeof authConfig>,
      ) => ({
        session: {
          // 프론트(다른 origin)에서 보내는 POST 등에도 세션 쿠키를 인정
          trustedOrigins: [auth.frontendUrl],
        },
        oidc: {
          // Google Console 에 등록할 리디렉션 URI
          callbackUrl: `${auth.appUrl}/api/auth/oidc/:provider/callback`,
          providers: {
            google: google({
              clientId: oauth.google.clientId,
              clientSecret: oauth.google.clientSecret,
            }),
          },
        },
      }),
    }),
  ],
  providers: [RedisAuthStore, SessionAuth, OidcAccountLinker],
})
export class AuthCoreModule {}
