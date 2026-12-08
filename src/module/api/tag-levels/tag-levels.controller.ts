import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiTags } from '@nestjs/swagger';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { TagLevelsQuery } from './dto/tag-levels.query.js';
import { TagLevelsService } from './tag-levels.service.js';
import { TagLevelResponse } from './type/tag-level.response.type.js';

@ApiTags('tag-levels')
@ApiAuth()
@Controller('users')
export class TagLevelsController {
  constructor(private readonly tagLevels: TagLevelsService) {}

  /**
   * 내 태그별 숙련도
   *
   * @remarks
   * 기본은 모든 태그 (slug 순). 레벨은 온도와 같은 눈금(0~100)이다.
   * 통과 기록(기록할 때의 온도·태그)으로 계산하고, 최근 기록일수록 크게 반영한다(반감기 30일).
   * 실패 기록은 넣지 않는다. 같은 문제는 가장 최근 통과 하나만 센다.
   * 푼 기록이 없는 태그는 온보딩 레벨이고, 많이 풀수록 온보딩 비중이 준다.
   */
  @Get('me/tag-levels')
  @ApiSuccessResponse(TagLevelResponse, { isArray: true })
  @ApiBadRequestResponse({
    description: '형식이 틀림 (error.details 에 항목별 메시지)',
    type: ErrorResponse,
  })
  list(
    @Query() query: TagLevelsQuery,
    @CurrentUser() user: User,
  ): Promise<TagLevelResponse[]> {
    return this.tagLevels.list(user.id, query.tags);
  }
}
