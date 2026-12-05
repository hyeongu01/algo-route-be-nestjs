import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ApiAuthGuard } from '@/lib/auth/guards/api-auth.guard.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import { IS_AUTH_OPTIONAL } from './auth-metadata.js';

/**
 * 사용자 API(/api) 컨트롤러에 붙인다: 세션 로그인 필수 + Swagger 에 쿠키 인증 표시.
 * 전역 가드가 없으므로, 빠뜨리면 그 컨트롤러는 로그인 없이 열린다.
 */
export const ApiAuth = () =>
  applyDecorators(
    UseGuards(ApiAuthGuard),
    ApiCookieAuth(),
    ApiUnauthorizedResponse({
      description: '로그인 세션이 없거나 만료됨',
      type: ErrorResponse,
    }),
  );

/**
 * 로그인하지 않아도 되는 사용자 API. 세션이 있으면 request.user 를 채운다.
 * 사용자는 @OptionalUser() 로 받는다 (없으면 null). 만료된 세션도 비로그인으로 다룬다 (401 아님).
 */
export const ApiOptionalAuth = () =>
  applyDecorators(
    SetMetadata(IS_AUTH_OPTIONAL, true),
    UseGuards(ApiAuthGuard),
    ApiCookieAuth(),
  );
