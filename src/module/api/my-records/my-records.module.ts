import { Module } from '@nestjs/common';
import { TagLevelsModule } from '@/module/api/tag-levels/tag-levels.module.js';
import { MyRecordsController } from './my-records.controller.js';
import { MyRecordsService } from './my-records.service.js';

/** 내 풀이 기록·통계 (/api/v1/users/me/problems, /stats) */
@Module({
  imports: [TagLevelsModule],
  controllers: [MyRecordsController],
  providers: [MyRecordsService],
})
export class MyRecordsModule {}
