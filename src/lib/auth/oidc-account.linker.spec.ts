import type {
  AuthenticationRegistry,
  OidcProfile,
} from '@nestjs/authentication';
import { Prisma } from '@/lib/prisma/generated/client.js';
import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { OidcAccountLinker } from './oidc-account.linker.js';

const profile = (over: Partial<OidcProfile> = {}): OidcProfile => ({
  provider: 'google',
  subject: 'g-123',
  email: 'a@b.com',
  emailVerified: true,
  name: 'kim',
  claims: {},
  ...over,
});

describe('OidcAccountLinker', () => {
  const findUnique = vi.fn();
  const create = vi.fn();
  const prisma = {
    userIdentity: { findUnique },
    user: { create },
  } as unknown as PrismaService;
  const registry = {
    registerHandler: vi.fn(),
  } as unknown as AuthenticationRegistry;
  const linker = new OidcAccountLinker(prisma, registry);

  beforeEach(() => {
    findUnique.mockReset();
    create.mockReset();
  });

  it('이미 연결된 계정이면 그 사용자', async () => {
    findUnique.mockResolvedValue({ userId: 'u1' });
    await expect(linker.resolveUser(profile())).resolves.toEqual({ id: 'u1' });
    expect(create).not.toHaveBeenCalled();
  });

  it('처음이면 (provider, subject) 와 함께 사용자를 만든다', async () => {
    findUnique.mockResolvedValue(null);
    create.mockResolvedValue({ id: 'new' });
    await expect(linker.resolveUser(profile())).resolves.toEqual({ id: 'new' });
    expect(create.mock.calls[0][0].data.identities.create).toEqual({
      provider: 'google',
      subject: 'g-123',
    });
  });

  it('인증되지 않은 이메일이면 거부(null)', async () => {
    findUnique.mockResolvedValue(null);
    await expect(
      linker.resolveUser(profile({ emailVerified: false })),
    ).resolves.toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it('동시에 처음 로그인해 unique 충돌이 나면 먼저 만든 사용자', async () => {
    findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ userId: 'u1' });
    create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(linker.resolveUser(profile())).resolves.toEqual({ id: 'u1' });
  });
});
