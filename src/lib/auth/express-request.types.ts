import type { User } from '@/lib/prisma/generated/client.js';

// 영역 가드가 넣는 request.user 의 타입
declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}
