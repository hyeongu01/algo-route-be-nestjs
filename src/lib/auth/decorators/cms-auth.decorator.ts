import { applyDecorators, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CmsAuthGuard } from '@/lib/auth/cms/cms-auth.guard.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';

/** Swagger 의 CMS 세션 쿠키 인증 이름 (swagger.setup.ts 에서 등록) */
export const CMS_COOKIE_AUTH = 'cms_session';

/**
 * CMS(/cms) 컨트롤러에 붙인다: 관리자 로그인 + 인증 앱 코드 확인까지 마친 세션만 통과.
 * 빠뜨리면 그 컨트롤러는 로그인 없이 열린다.
 */
export const CmsAuth = () =>
  applyDecorators(
    UseGuards(CmsAuthGuard),
    ApiCookieAuth(CMS_COOKIE_AUTH),
    ApiUnauthorizedResponse({
      description:
        'CMS 세션이 없음(error.code: login_required) 또는 인증 앱 코드 확인 전(error.code: totp_required)',
      type: ErrorResponse,
    }),
    ApiForbiddenResponse({
      description: '다른 출처에서 보낸 쓰기 요청',
      type: ErrorResponse,
    }),
  );
