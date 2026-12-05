import { Module } from '@nestjs/common';
import { ProblemAttemptsController } from './problem-attempts.controller.js';
import { ProblemsController } from './problems.controller.js';
import { ProblemsService } from './problems.service.js';

/** 문제 (/api/v1/problems) */
@Module({
  controllers: [ProblemsController, ProblemAttemptsController],
  providers: [ProblemsService],
})
export class ProblemsModule {}
