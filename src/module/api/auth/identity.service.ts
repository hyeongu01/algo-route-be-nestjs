import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { UserIdentity } from '@/lib/prisma/generated/client.js';

@Injectable()
export class IdentityService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string): Promise<UserIdentity[]> {
    return this.prisma.userIdentity.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** 연동 해제. 내 것이 아니면 404, 마지막 하나면 409 (로그인할 수단이 없어진다) */
  async unlink(userId: string, identityId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // 같은 사용자의 해제를 한 줄로 세운다: 동시에 남은 두 개를 지워 0개가 되는 것을 막는다
      await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;

      const identities = await tx.userIdentity.findMany({
        where: { userId },
        select: { id: true },
      });
      if (!identities.some(({ id }) => id === identityId)) {
        throw new NotFoundException();
      }
      if (identities.length <= 1) {
        throw new ConflictException('마지막 로그인 수단은 해제할 수 없습니다');
      }
      await tx.userIdentity.delete({ where: { id: identityId } });
    });
  }
}
