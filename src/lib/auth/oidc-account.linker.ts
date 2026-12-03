import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  OidcAccountResolver,
  type OidcProfile,
} from '@nestjs/authentication';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import { Prisma } from '@/lib/prisma/generated/client.js';

/**
 * Google 등 외부 계정을 우리 사용자와 연결한다.
 * - (provider, subject) 로 찾는다. 이메일은 바뀔 수 있어 기준으로 쓰지 않는다.
 * - 처음 로그인하면 사용자를 만든다. 제공자가 인증한 이메일일 때만 허용한다.
 * - 같은 이메일의 기존 계정에 자동으로 연결하지 않는다 (계정 선점 공격 방지).
 */
@Injectable()
export class OidcAccountLinker extends OidcAccountResolver {
  constructor(
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('oidc', this);
  }

  async resolveUser(profile: OidcProfile): Promise<{ id: string } | null> {
    const existing = await this.findByIdentity(profile);
    if (existing) return existing;

    // null 을 돌려주면 403 (account not allowed)
    if (!profile.emailVerified) return null;

    try {
      const user = await this.prisma.user.create({
        data: {
          email: profile.email,
          name: profile.name,
          picture: profile.picture,
          identities: {
            create: {
              provider: profile.provider,
              subject: profile.subject,
            },
          },
        },
        select: { id: true },
      });
      return user;
    } catch (error) {
      // 같은 계정으로 동시에 처음 로그인한 경우: 먼저 만든 쪽을 쓴다
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return this.findByIdentity(profile);
      }
      throw error;
    }
  }

  private async findByIdentity({
    provider,
    subject,
  }: OidcProfile): Promise<{ id: string } | null> {
    const identity = await this.prisma.userIdentity.findUnique({
      where: { provider_subject: { provider, subject } },
      select: { userId: true },
    });
    return identity ? { id: identity.userId } : null;
  }
}
