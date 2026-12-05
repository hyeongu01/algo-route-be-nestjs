import {
  createParamDecorator,
  type ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { CmsAdmin } from '@/lib/auth/express-request.types.js';

/** @CmsAuth() 를 통과한 관리자. 관리자 정보는 DB 에 없어 세션의 이메일만 있다 */
export const CurrentAdmin = createParamDecorator(
  (_data: unknown, context: ExecutionContext): CmsAdmin => {
    const admin = context.switchToHttp().getRequest<Request>().cmsAdmin;
    if (!admin) throw new UnauthorizedException('CMS 로그인이 필요합니다');
    return admin;
  },
);
