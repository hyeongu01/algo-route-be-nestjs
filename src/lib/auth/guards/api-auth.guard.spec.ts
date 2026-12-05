import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiAuthGuard } from './api-auth.guard.js';
import type { SessionAuth } from '@/lib/auth/session.auth.js';
import type { User } from '@/lib/prisma/generated/client.js';

const user = { id: 'u1', email: 'a@b.com' } as User;

function setup({ isPublic = false, isOptional = false } = {}) {
  const request: { user?: User } = {};
  const context = {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  const reflector = {
    getAllAndOverride: vi.fn((key: string) =>
      key === 'auth:isOptional' ? isOptional : isPublic,
    ),
  } as unknown as Reflector;
  const authenticate = vi.fn();
  const guard = new ApiAuthGuard(reflector, {
    authenticate,
  } as unknown as SessionAuth);
  return { guard, context, request, authenticate };
}

describe('ApiAuthGuard', () => {
  it('세션이 있으면 사용자를 request.user 에 넣는다', async () => {
    const { guard, context, request, authenticate } = setup();
    authenticate.mockResolvedValue({ user, session: {} });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toBe(user);
  });

  it('세션이 없으면 401', async () => {
    const { guard, context, request, authenticate } = setup();
    authenticate.mockResolvedValue(null);

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(request.user).toBeUndefined();
  });

  it('2단계 인증이 남은 세션은 401', async () => {
    const { guard, context, authenticate } = setup();
    authenticate.mockResolvedValue({ user, mfa: 'pending' });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('@Public() 라우트는 세션을 보지 않고 통과', async () => {
    const { guard, context, authenticate } = setup({ isPublic: true });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(authenticate).not.toHaveBeenCalled();
  });

  describe('@ApiOptionalAuth()', () => {
    it('세션이 없으면 비로그인으로 통과 (request.user 없음)', async () => {
      const { guard, context, request, authenticate } = setup({
        isOptional: true,
      });
      authenticate.mockResolvedValue(null);

      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(request.user).toBeUndefined();
    });

    it('세션이 있으면 사용자를 넣는다', async () => {
      const { guard, context, request, authenticate } = setup({
        isOptional: true,
      });
      authenticate.mockResolvedValue({ user, session: {} });

      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(request.user).toBe(user);
    });

    it('2단계 인증이 남은 세션은 비로그인으로 다룬다', async () => {
      const { guard, context, request, authenticate } = setup({
        isOptional: true,
      });
      authenticate.mockResolvedValue({ user, mfa: 'pending' });

      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(request.user).toBeUndefined();
    });
  });
});
