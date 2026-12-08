import { Module } from '@nestjs/common';
import { TagLevelsModule } from '@/module/api/tag-levels/tag-levels.module.js';
import { MyProblemController } from './my-problem.controller.js';
import { ProblemsController } from './problems.controller.js';
import { ProblemsService } from './problems.service.js';

/** 문제 (/api/v1/problems) */
@Module({
  imports: [TagLevelsModule],
  controllers: [ProblemsController, MyProblemController],
  providers: [ProblemsService],
})
export class ProblemsModule {}
