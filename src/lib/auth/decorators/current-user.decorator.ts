import {
  createParamDecorator,
  type ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '@/lib/prisma/generated/client.js';

/**
 * 영역 가드가 request.user 에 넣은 로그인 사용자.
 * 가드가 없는 라우트에서 쓰면 사용자가 없으므로 401 (가드를 빠뜨려도 남의 정보가 새지 않게).
 */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): User => {
    const user = context.switchToHttp().getRequest<Request>().user;
    if (!user) throw new UnauthorizedException();
    return user;
  },
);
