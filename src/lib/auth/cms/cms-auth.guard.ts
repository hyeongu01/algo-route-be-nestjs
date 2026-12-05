import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import type { Request } from 'express';
import { authConfig } from '@/config/namespace/auth.config.js';
import { corsConfig } from '@/config/namespace/cors.config.js';
import { CmsAuthService } from './cms-auth.service.js';
import { isCrossOriginWrite } from './cms-cookie.js';

/**
 * CMS 영역 가드 (@CmsAuth()). 사용자 API 가드(ApiAuthGuard)와 따로 돈다:
 * CMS 세션 쿠키(__Host-cms_sid)만 보고, 사용자 세션은 보지 않는다.
 * Google 로그인과 인증 앱 코드 확인을 모두 마친 세션만 통과한다.
 */
@Injectable()
export class CmsAuthGuard implements CanActivate {
  private readonly trustedOrigins: string[];

  constructor(
    private readonly cmsAuth: CmsAuthService,
    @Inject(authConfig.KEY) auth: ConfigType<typeof authConfig>,
    @Inject(corsConfig.KEY) cors: ConfigType<typeof corsConfig>,
  ) {
    this.trustedOrigins = [auth.frontendUrl, ...cors.origins];
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    if (
      isCrossOriginWrite(request.method, request.headers, this.trustedOrigins)
    ) {
      throw new ForbiddenException('허용되지 않은 출처의 요청입니다');
    }

    const session = await this.cmsAuth.currentSession(request);
    if (!session) {
      throw new UnauthorizedException({
        message: 'CMS 로그인이 필요합니다',
        errorCode: 'login_required',
      });
    }
    if (session.mfa !== 'verified') {
      throw new UnauthorizedException({
        message: '인증 앱 코드 확인이 필요합니다',
        errorCode: 'totp_required',
      });
    }
    request.cmsAdmin = { email: session.email };
    return true;
  }
}
