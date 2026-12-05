import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { SessionAuth } from '@/lib/auth/session.auth.js';
import { IS_PUBLIC } from '@/lib/auth/decorators/public.decorator.js';
import { IS_AUTH_OPTIONAL } from '@/lib/auth/decorators/auth-metadata.js';
import '@/lib/auth/express-request.types.js';

/**
 * 사용자 API(/api) 인증. 서버 세션에서 로그인 사용자를 꺼내 request.user 에 넣는다.
 * 쿠키 읽기, 다른 origin 의 쓰기 요청 차단, 세션 연장(idle), 사용자 조회는 SessionAuth 가 한다.
 * 컨트롤러에는 @ApiAuth() (로그인 필수) 또는 @ApiOptionalAuth() (있으면 사용) 로 붙인다.
 */
@Injectable()
export class ApiAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessionAuth: SessionAuth,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const result = await this.sessionAuth.authenticate(context);
    // 2단계 인증이 남은 세션은 로그인으로 치지 않는다
    if (!result || result.mfa === 'pending') {
      const isOptional = this.reflector.getAllAndOverride<boolean>(
        IS_AUTH_OPTIONAL,
        [context.getHandler(), context.getClass()],
      );
      // 선택 인증: 세션이 없거나 만료됐으면 비로그인으로 통과 (request.user 없음)
      if (isOptional) return true;
      throw new UnauthorizedException();
    }

    context.switchToHttp().getRequest<Request>().user = result.user;
    return true;
  }
}
