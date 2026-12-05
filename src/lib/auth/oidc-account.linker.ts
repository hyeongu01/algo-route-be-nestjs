import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  OidcAccountResolver,
  type OidcProfile,
  type OidcResolveContext,
} from '@nestjs/authentication';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import { Prisma } from '@/lib/prisma/generated/client.js';
import { OidcRejectedError } from './oidc-rejected.error.js';
import { CMS_OIDC_PROVIDER, CmsAdminIdentified } from './cms/cms-oidc.js';

type Resolved = { id: string } | null;

/**
 * Google 등 외부 계정을 우리 사용자와 연결한다.
 * - (provider, subject) 로 찾는다. 이메일은 바뀔 수 있어 기준으로 쓰지 않는다.
 * - 가입: 제공자가 인증한 이메일만. 이미 있는 이메일이면 막는다 (email_taken).
 *   같은 이메일의 기존 계정에 자동으로 연결하지 않는다 (계정 선점 공격 방지).
 * - 연동: 로그인한 사용자가 ?link=true 로 시작했을 때(context.linkTo)만 계정을 추가한다.
 *   두 계정에 모두 로그인해 소유를 증명했으므로 이메일은 보지 않는다.
 * - CMS 로그인(cms-google)은 사용자와 무관하다: 사용자를 찾거나 만들지 않고 CmsAdminIdentified 를 던진다
 *   (라이브러리가 사용자 세션을 만들기 전에 빠져나간다. CmsAuthService 가 받는다).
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

  async resolveUser(
    profile: OidcProfile,
    _tokens?: unknown,
    context: OidcResolveContext = {},
  ): Promise<Resolved> {
    if (profile.provider === CMS_OIDC_PROVIDER) {
      throw new CmsAdminIdentified(profile);
    }
    const ownerId = await this.findOwner(profile);

    if (context.linkTo) return this.link(profile, ownerId, context.linkTo.id);
    if (ownerId) return { id: ownerId };
    return this.signUp(profile);
  }

  private async link(
    profile: OidcProfile,
    ownerId: string | null,
    userId: string,
  ): Promise<Resolved> {
    if (ownerId === userId) return { id: userId }; // 이미 내 계정에 연결됨
    if (ownerId) throw new OidcRejectedError('already_linked');

    try {
      await this.prisma.userIdentity.create({
        data: { provider: profile.provider, subject: profile.subject, userId },
      });
      return { id: userId };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // 그 사이 같은 계정이 다른 곳에서 연결된 경우
      if ((await this.findOwner(profile)) === userId) return { id: userId };
      throw new OidcRejectedError('already_linked');
    }
  }

  private async signUp(profile: OidcProfile): Promise<Resolved> {
    const email = profile.email?.trim().toLowerCase();
    // null 을 돌려주면 403 (account not allowed)
    if (!profile.emailVerified || !email) return null;

    try {
      return await this.prisma.user.create({
        data: {
          email,
          name: profile.name?.trim() || email.split('@')[0],
          picture: profile.picture,
          identities: {
            create: { provider: profile.provider, subject: profile.subject },
          },
        },
        select: { id: true },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // 같은 계정으로 동시에 처음 로그인한 경우: 먼저 만든 쪽을 쓴다
      const ownerId = await this.findOwner(profile);
      if (ownerId) return { id: ownerId };
      // 아니면 이메일이 이미 다른 사용자에게 있다
      throw new OidcRejectedError('email_taken');
    }
  }

  private async findOwner({
    provider,
    subject,
  }: OidcProfile): Promise<string | null> {
    const identity = await this.prisma.userIdentity.findUnique({
      where: { provider_subject: { provider, subject } },
      select: { userId: true },
    });
    return identity?.userId ?? null;
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
