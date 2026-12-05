import { HttpException, UnauthorizedException } from '@nestjs/common';
import type { OidcProfile, OidcService } from '@nestjs/authentication';
import type { Request } from 'express';
import type { PinoLogger } from 'nestjs-pino';
import type { RedisService } from '@/lib/redis/redis.service.js';
import { CmsAuthService } from './cms-auth.service.js';
import { CMS_OIDC_PROVIDER, CmsAdminIdentified } from './cms-oidc.js';
import type { CmsSession, CmsSessionStore } from './cms-session.store.js';
import { base32Decode, hotp, totpStep } from './totp.js';

const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const ADMIN = 'admin@example.com';

const profile = (over: Partial<OidcProfile> = {}): OidcProfile => ({
  provider: CMS_OIDC_PROVIDER,
  subject: 's',
  email: ADMIN,
  emailVerified: true,
  claims: {},
  ...over,
});

const request = (cookie?: string) =>
  ({
    method: 'POST',
    headers: cookie ? { cookie: `__Host-cms_sid=${cookie}` } : {},
  }) as unknown as Request;

const pending: CmsSession = {
  id: 'old',
  email: ADMIN,
  mfa: 'pending',
  expiresAt: Date.now() + 60_000,
};

function setup({ email = ADMIN as string | null } = {}) {
  const finish = vi.fn();
  const oidc = { start: vi.fn(), finish } as unknown as OidcService;
  const sessions = {
    create: vi.fn().mockResolvedValue({ token: 'new-token' }),
    find: vi.fn(),
    delete: vi.fn().mockResolvedValue(true),
  };
  // Redis: 시도 횟수, 마지막 사용 단계
  let attempts = 0;
  let lastStep = -1;
  const eval_ = vi.fn(
    (script: string, { arguments: args }: { arguments: string[] }) => {
      if (script.includes('INCR')) return Promise.resolve(++attempts);
      const step = Number(args[0]);
      if (lastStep >= step) return Promise.resolve(0);
      lastStep = step;
      return Promise.resolve(1);
    },
  );
  const redis = {
    getClient: () => ({ eval: eval_, del: vi.fn(() => ((attempts = 0), 1)) }),
  } as unknown as RedisService;
  const logger = {
    warn: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  } as unknown as PinoLogger;
  const service = new CmsAuthService(
    oidc,
    sessions as unknown as CmsSessionStore,
    redis,
    { email, totpSecret: SECRET },
    logger,
  );
  return { service, finish, sessions };
}

const codeNow = () => hotp(base32Decode(SECRET), totpStep(Date.now()));

describe('CmsAuthService.finishLogin', () => {
  it('관리자 이메일이면 2차 확인 대기 세션을 주고 확인 화면으로 보낸다', async () => {
    const { service, finish, sessions } = setup();
    finish.mockRejectedValue(
      new CmsAdminIdentified(profile({ email: 'Admin@Example.com' })),
    );

    const result = await service.finishLogin(request(), {});

    expect(sessions.create).toHaveBeenCalledWith(ADMIN, 'pending');
    expect(result.path).toBe('/cms/login/verify');
    expect(result.cookies[0]).toMatch(
      /^__Host-cms_sid=new-token;.*SameSite=Strict/,
    );
  });

  it.each([
    ['다른 이메일', profile({ email: 'other@example.com' })],
    ['인증되지 않은 이메일', profile({ emailVerified: false })],
  ])('%s 이면 세션 없이 not_admin', async (_, p) => {
    const { service, finish, sessions } = setup();
    finish.mockRejectedValue(new CmsAdminIdentified(p));

    const result = await service.finishLogin(request(), {});

    expect(result.path).toBe('/cms/login?error=not_admin');
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('OIDC 실패(state 만료 등)는 failed', async () => {
    const { service, finish } = setup();
    finish.mockRejectedValue(new UnauthorizedException());
    expect((await service.finishLogin(request(), {})).path).toBe(
      '/cms/login?error=failed',
    );
  });

  it('관리자가 설정되지 않았으면 OIDC 를 부르지 않고 failed', async () => {
    const { service, finish } = setup({ email: null });
    expect((await service.finishLogin(request(), {})).path).toBe(
      '/cms/login?error=failed',
    );
    expect(finish).not.toHaveBeenCalled();
  });
});

describe('CmsAuthService.verifyTotp', () => {
  it('맞는 코드면 대기 세션을 버리고 새 확인됨 세션을 준다', async () => {
    const { service, sessions } = setup();
    sessions.find.mockResolvedValue(pending);

    const cookie = await service.verifyTotp(request('t'), codeNow());

    expect(sessions.delete).toHaveBeenCalledWith('old');
    expect(sessions.create).toHaveBeenCalledWith(ADMIN, 'verified');
    expect(cookie).toMatch(/^__Host-cms_sid=new-token;/);
  });

  it('틀린 코드는 invalid_code', async () => {
    const { service, sessions } = setup();
    sessions.find.mockResolvedValue(pending);
    await expect(
      service.verifyTotp(request('t'), '000000'),
    ).rejects.toMatchObject({
      response: { errorCode: 'invalid_code' },
    });
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('같은 코드는 두 번 쓸 수 없다', async () => {
    const { service, sessions } = setup();
    sessions.find.mockResolvedValue(pending);
    const code = codeNow();
    await service.verifyTotp(request('t'), code);
    await expect(service.verifyTotp(request('t'), code)).rejects.toMatchObject({
      response: { errorCode: 'invalid_code' },
    });
  });

  it('5번 틀리면 맞는 코드도 429', async () => {
    const { service, sessions } = setup();
    sessions.find.mockResolvedValue(pending);
    for (let i = 0; i < 5; i++) {
      await expect(
        service.verifyTotp(request('t'), '000000'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    }
    const error = await service
      .verifyTotp(request('t'), codeNow())
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);
  });

  it.each([
    ['세션 없음', null],
    ['이미 확인된 세션', { ...pending, mfa: 'verified' as const }],
    ['ADMIN_EMAIL 이 바뀐 뒤의 세션', { ...pending, email: 'old@example.com' }],
  ])('%s 이면 login_required', async (_, session) => {
    const { service, sessions } = setup();
    sessions.find.mockResolvedValue(session);
    await expect(
      service.verifyTotp(request('t'), codeNow()),
    ).rejects.toMatchObject({
      response: { errorCode: 'login_required' },
    });
  });
});
