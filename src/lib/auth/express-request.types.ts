import type { User } from '@/lib/prisma/generated/client.js';

/** CMS 관리자. DB 에 저장하지 않고 세션의 이메일만 있다 */
export interface CmsAdmin {
  email: string;
}

// 영역 가드가 넣는 값의 타입
declare global {
  namespace Express {
    interface Request {
      /** ApiAuthGuard (사용자 API) */
      user?: User;
      /** CmsAuthGuard (CMS) */
      cmsAdmin?: CmsAdmin;
    }
  }
}
