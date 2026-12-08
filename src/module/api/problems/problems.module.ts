import { Module } from '@nestjs/common';
import { TagLevelsModule } from '@/module/api/tag-levels/tag-levels.module.js';
import { AttemptDraftsService } from './attempt-drafts.service.js';
import { AttemptsController } from './attempts.controller.js';
import { MyProblemController } from './my-problem.controller.js';
import { ProblemsController } from './problems.controller.js';
import { ProblemsService } from './problems.service.js';

/** 문제 (/api/v1/problems), 진행 중 풀이 (/api/v1/attempts) */
@Module({
  imports: [TagLevelsModule],
  controllers: [ProblemsController, MyProblemController, AttemptsController],
  providers: [ProblemsService, AttemptDraftsService],
})
export class ProblemsModule {}
