import { Module } from '@nestjs/common';
import { CmsProblemsController } from './cms-problems.controller.js';
import { CmsProblemsService } from './cms-problems.service.js';
import { SpiceAuditController } from './spice-audit/spice-audit.controller.js';
import { SpiceAuditService } from './spice-audit/spice-audit.service.js';

/** 문제 관리 (/cms/v1/problems) */
@Module({
  // SpiceAuditController(problems/spice-audit)가 CmsProblemsController(problems/:id) 보다 먼저여야 한다
  controllers: [SpiceAuditController, CmsProblemsController],
  providers: [CmsProblemsService, SpiceAuditService],
})
export class CmsProblemsModule {}
