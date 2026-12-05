import { Module } from '@nestjs/common';
import { CmsTagsController } from './cms-tags.controller.js';
import { CmsTagsService } from './cms-tags.service.js';

/** 태그 관리 (/cms/v1/tags) */
@Module({
  controllers: [CmsTagsController],
  providers: [CmsTagsService],
})
export class CmsTagsModule {}
