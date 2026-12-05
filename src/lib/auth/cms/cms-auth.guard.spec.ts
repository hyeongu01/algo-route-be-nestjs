import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { CmsAuthGuard } from './cms-auth.guard.js';
import type { CmsAuthService } from './cms-auth.service.js';
import type { CmsSession } from './cms-session.store.js';

const session = (mfa: CmsSession['mfa']): CmsSession => ({
  id: 'id',
  email: 'admin@example.com',
  mfa,
  expiresAt: Date.now() + 1000,
});

function setup(
  current: CmsSession | null,
  headers: Record<string, string> = {},
  method = 'GET',
) {
  const request: Record<string, unknown> = { method, headers };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  const cmsAuth = {
    currentSession: vi.fn().mockResolvedValue(current),
  } as unknown as CmsAuthService;
  const guard = new CmsAuthGuard(
    cmsAuth,
    { frontendUrl: 'http://localhost:3001', appUrl: '' },
    { origins: [] },
  );
  return { guard, context, request };
}

describe('CmsAuthGuard', () => {
  it('2차 확인까지 마친 세션만 통과하고 request.cmsAdmin 을 채운다', async () => {
    const { guard, context, request } = setup(session('verified'));
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.cmsAdmin).toEqual({ email: 'admin@example.com' });
  });

  it('세션이 없으면 401 login_required', async () => {
    const { guard, context } = setup(null);
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: { errorCode: 'login_required' },
    });
  });

  it('2차 확인 대기 세션은 401 totp_required', async () => {
    const { guard, context, request } = setup(session('pending'));
    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: { errorCode: 'totp_required' },
    });
    expect(request.cmsAdmin).toBeUndefined();
  });

  it('다른 출처의 쓰기 요청은 세션이 있어도 403', async () => {
    const { guard, context } = setup(
      session('verified'),
      { origin: 'https://evil.example' },
      'POST',
    );
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('프론트 출처의 쓰기 요청은 통과', async () => {
    const { guard, context } = setup(
      session('verified'),
      { origin: 'http://localhost:3001' },
      'POST',
    );
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});
