import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { OidcController } from './oidc.controller.js';
import { IdentityController } from './identity.controller.js';
import { IdentityService } from './identity.service.js';

/** 인증 관련 HTTP 라우트 (/api/v1/auth). 세션·OIDC 설정은 src/lib/auth 의 AuthCoreModule */
@Module({
  controllers: [AuthController, OidcController, IdentityController],
  providers: [IdentityService],
})
export class AuthModule {}
