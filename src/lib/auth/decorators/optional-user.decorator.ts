import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '@/lib/prisma/generated/client.js';

/** @ApiOptionalAuth() 라우트의 로그인 사용자. 비로그인이면 null */
export const OptionalUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): User | null =>
    context.switchToHttp().getRequest<Request>().user ?? null,
);
