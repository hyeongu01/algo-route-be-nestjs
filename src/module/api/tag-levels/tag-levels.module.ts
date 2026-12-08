import { Module } from '@nestjs/common';
import { TagLevelsController } from './tag-levels.controller.js';
import { TagLevelsService } from './tag-levels.service.js';

/** 내 태그별 숙련도 (/api/v1/users/me/tag-levels). 갱신은 ProblemsModule 이 기록을 남길 때 부른다 */
@Module({
  controllers: [TagLevelsController],
  providers: [TagLevelsService],
  exports: [TagLevelsService],
})
export class TagLevelsModule {}
