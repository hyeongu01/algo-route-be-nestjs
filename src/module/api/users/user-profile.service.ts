import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { User } from '@/lib/prisma/generated/client.js';
import type { UpdateProfileBody } from './dto/update-profile.body.js';

@Injectable()
export class UserProfileService {
  constructor(private readonly prisma: PrismaService) {}

  update(userId: string, body: UpdateProfileBody): Promise<User> {
    return this.prisma.user.update({
      where: { id: userId },
      data: { name: body.name },
    });
  }
}
