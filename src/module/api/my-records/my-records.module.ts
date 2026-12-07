import { Module } from '@nestjs/common';
import { MyRecordsController } from './my-records.controller.js';
import { MyRecordsService } from './my-records.service.js';

/** 내 풀이 기록·통계 (/api/v1/users/me/problems, /stats) */
@Module({
  controllers: [MyRecordsController],
  providers: [MyRecordsService],
})
export class MyRecordsModule {}
