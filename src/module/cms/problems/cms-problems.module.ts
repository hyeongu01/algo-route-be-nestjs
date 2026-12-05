import { Module } from '@nestjs/common';
import { CmsProblemsController } from './cms-problems.controller.js';
import { CmsProblemsService } from './cms-problems.service.js';

/** 문제 관리 (/cms/v1/problems) */
@Module({
  controllers: [CmsProblemsController],
  providers: [CmsProblemsService],
})
export class CmsProblemsModule {}
