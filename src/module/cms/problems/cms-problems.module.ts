import { Module } from '@nestjs/common';
import { CmsProblemsController } from './cms-problems.controller.js';
import { CmsProblemsService } from './cms-problems.service.js';
import { TemperatureAuditController } from './temperature-audit/temperature-audit.controller.js';
import { TemperatureAuditService } from './temperature-audit/temperature-audit.service.js';

/** 문제 관리 (/cms/v1/problems) */
@Module({
  // TemperatureAuditController(problems/temperature-audit)가 CmsProblemsController(problems/:id) 보다 먼저여야 한다
  controllers: [TemperatureAuditController, CmsProblemsController],
  providers: [CmsProblemsService, TemperatureAuditService],
})
export class CmsProblemsModule {}
