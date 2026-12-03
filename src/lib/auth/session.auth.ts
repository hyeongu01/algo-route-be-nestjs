import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { User } from '@/lib/prisma/generated/client.js';

/** 세션 쿠키(__Host-sid)로 요청마다 사용자를 불러온다. 사용자가 없으면 세션이 끝난다. */
@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
  constructor(
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected validate(session: SessionRecord) {
    return this.prisma.user.findUnique({ where: { id: session.userId } });
  }
}
