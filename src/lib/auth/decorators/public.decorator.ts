import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'auth:isPublic';

/** 영역 가드(@ApiAuth 등)가 붙은 컨트롤러 안에서 이 라우트만 로그인 없이 연다 */
export const Public = () => SetMetadata(IS_PUBLIC, true);
