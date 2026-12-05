import type {
  AuthenticationRegistry,
  OidcProfile,
} from '@nestjs/authentication';
import { Prisma } from '@/lib/prisma/generated/client.js';
import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { OidcAccountLinker } from './oidc-account.linker.js';
import { OidcRejectedError } from './oidc-rejected.error.js';
import { CMS_OIDC_PROVIDER, CmsAdminIdentified } from './cms/cms-oidc.js';

const profile = (over: Partial<OidcProfile> = {}): OidcProfile => ({
  provider: 'google',
  subject: 'g-123',
  email: 'a@b.com',
  emailVerified: true,
  name: 'kim',
  claims: {},
  ...over,
});

const uniqueViolation = () =>
  new Prisma.PrismaClientKnownRequestError('dup', {
    code: 'P2002',
    clientVersion: 'test',
  });

describe('OidcAccountLinker', () => {
  const findUnique = vi.fn();
  const createIdentity = vi.fn();
  const createUser = vi.fn();
  const prisma = {
    userIdentity: { findUnique, create: createIdentity },
    user: { create: createUser },
  } as unknown as PrismaService;
  const registry = {
    registerHandler: vi.fn(),
  } as unknown as AuthenticationRegistry;
  const linker = new OidcAccountLinker(prisma, registry);

  beforeEach(() => {
    findUnique.mockReset();
    createIdentity.mockReset();
    createUser.mockReset();
  });

  describe('로그인·가입', () => {
    it('이미 연결된 계정이면 그 사용자', async () => {
      findUnique.mockResolvedValue({ userId: 'u1' });
      await expect(linker.resolveUser(profile())).resolves.toEqual({
        id: 'u1',
      });
      expect(createUser).not.toHaveBeenCalled();
    });

    it('처음이면 소문자 이메일과 (provider, subject) 로 사용자를 만든다', async () => {
      findUnique.mockResolvedValue(null);
      createUser.mockResolvedValue({ id: 'new' });
      await expect(
        linker.resolveUser(profile({ email: 'A@B.com' })),
      ).resolves.toEqual({ id: 'new' });

      const { data } = createUser.mock.calls[0][0];
      expect(data.email).toBe('a@b.com');
      expect(data.identities.create).toEqual({
        provider: 'google',
        subject: 'g-123',
      });
    });

    it('이름이 없으면 이메일 @ 앞부분', async () => {
      findUnique.mockResolvedValue(null);
      createUser.mockResolvedValue({ id: 'new' });
      await linker.resolveUser(profile({ name: undefined }));
      expect(createUser.mock.calls[0][0].data.name).toBe('a');
    });

    it.each([
      ['인증되지 않은 이메일', { emailVerified: false }],
      ['이메일 없음', { email: undefined }],
    ])('%s 이면 거부(null)', async (_, over) => {
      findUnique.mockResolvedValue(null);
      await expect(linker.resolveUser(profile(over))).resolves.toBeNull();
      expect(createUser).not.toHaveBeenCalled();
    });

    it('이메일이 이미 있으면 email_taken', async () => {
      findUnique.mockResolvedValue(null);
      createUser.mockRejectedValue(uniqueViolation());
      await expect(linker.resolveUser(profile())).rejects.toMatchObject({
        reason: 'email_taken',
      });
    });

    it('같은 계정으로 동시에 처음 로그인하면 먼저 만든 사용자', async () => {
      findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ userId: 'u1' });
      createUser.mockRejectedValue(uniqueViolation());
      await expect(linker.resolveUser(profile())).resolves.toEqual({
        id: 'u1',
      });
    });
  });

  describe('연동 (linkTo)', () => {
    const link = (over: Partial<OidcProfile> = {}) =>
      linker.resolveUser(profile(over), undefined, { linkTo: { id: 'me' } });

    it('처음 보는 계정이면 내 사용자에 추가 (이메일 인증 여부는 보지 않음)', async () => {
      findUnique.mockResolvedValue(null);
      await expect(link({ emailVerified: false })).resolves.toEqual({
        id: 'me',
      });
      expect(createIdentity).toHaveBeenCalledWith({
        data: { provider: 'google', subject: 'g-123', userId: 'me' },
      });
      expect(createUser).not.toHaveBeenCalled();
    });

    it('이미 내 계정에 연결돼 있으면 그대로', async () => {
      findUnique.mockResolvedValue({ userId: 'me' });
      await expect(link()).resolves.toEqual({ id: 'me' });
      expect(createIdentity).not.toHaveBeenCalled();
    });

    it('다른 사용자에 연결된 계정이면 already_linked', async () => {
      findUnique.mockResolvedValue({ userId: 'other' });
      const error = await link().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(OidcRejectedError);
      expect(error).toMatchObject({ reason: 'already_linked' });
      expect(createIdentity).not.toHaveBeenCalled();
    });

    it('추가하는 사이 다른 사용자가 먼저 연결하면 already_linked', async () => {
      findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ userId: 'other' });
      createIdentity.mockRejectedValue(uniqueViolation());
      await expect(link()).rejects.toMatchObject({ reason: 'already_linked' });
    });
  });

  it('CMS 로그인은 사용자를 찾거나 만들지 않고 CmsAdminIdentified 로 빠져나간다', async () => {
    const cms = profile({ provider: CMS_OIDC_PROVIDER });
    await expect(linker.resolveUser(cms)).rejects.toEqual(
      new CmsAdminIdentified(cms),
    );
    expect(findUnique).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });
});
