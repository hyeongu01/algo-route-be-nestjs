import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ApiAuthGuard } from '@/lib/auth/guards/api-auth.guard.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';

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
