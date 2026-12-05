import { Module } from '@nestjs/common';
import { CmsAuthController } from './cms-auth.controller.js';

/** CMS 관리자 로그인 (/cms/v1/auth). 세션·TOTP 는 src/lib/auth/cms */
@Module({
  controllers: [CmsAuthController],
})
export class CmsAuthModule {}
