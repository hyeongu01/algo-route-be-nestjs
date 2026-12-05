import { Module } from '@nestjs/common';
import { CmsAuthModule } from './auth/cms-auth.module.js';
import { CmsProblemsModule } from './problems/cms-problems.module.js';
import { CmsTagsModule } from './tags/cms-tags.module.js';

/** CMS 관리자 API v1 (/cms/v1) */
@Module({
  imports: [CmsAuthModule, CmsTagsModule, CmsProblemsModule],
})
export class CmsV1Module {}
