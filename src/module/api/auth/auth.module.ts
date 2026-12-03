import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { OidcController } from './oidc.controller.js';

/** 인증 관련 HTTP 라우트 (/api/auth). 세션·OIDC 설정은 src/lib/auth 의 AuthCoreModule */
@Module({
  controllers: [AuthController, OidcController],
})
export class AuthModule {}
