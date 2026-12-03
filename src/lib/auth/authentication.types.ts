import type { User } from '@/lib/prisma/generated/client.js';

// @CurrentUser(), AuthenticationContext 등이 Prisma 의 User 타입을 쓰게 한다
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
  }
}
