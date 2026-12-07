import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiTags } from '@nestjs/swagger';
import {
  ApiAuth,
  ApiOptionalAuth,
} from '@/lib/auth/decorators/api-auth.decorator.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import {
  ApiPaginatedResponse,
  ApiSuccessResponse,
} from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import type { Paginated } from '@/common/pagination/paginated.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { RankingListQuery, RankingPeriodQuery } from './dto/ranking.query.js';
import { RankingsService } from './rankings.service.js';
import {
  MyRankingResponse,
  RankingItemResponse,
} from './type/ranking.response.type.js';

const BAD_REQUEST = '형식이 틀림 (error.details 에 항목별 메시지)';

@ApiTags('rankings')
@ApiOptionalAuth()
@Controller('rankings')
export class RankingsController {
  constructor(private readonly rankings: RankingsService) {}

  /**
   * 랭킹
   *
   * @remarks
   * 로그인하지 않아도 볼 수 있다. 이메일은 나가지 않고 id·이름·사진만 공개한다.
   * - 점수: 푼 문제마다 문제의 현재 온도 구간 점수를 더한다 (0~19°:1, 20~39°:2, 40~59°:3, 60~79°:5, 80°+:6). 같은 문제는 한 번만 센다
   * - period=all: 푼 문제가 있는 사용자를 score, solved 순으로. period=weekly: 최근 7일(KST, 오늘 포함)에 처음 푼 문제가 있는 사용자를 weeklyScore, weeklySolved 순으로
   * - 동점이면 같은 rank (1, 2, 2, 4). 표시 순서는 그 기간에 먼저 그 점수에 도달한 사람이 위
   */
  @Get()
  @ApiPaginatedResponse(RankingItemResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  list(
    @Query() query: RankingListQuery,
  ): Promise<Paginated<RankingItemResponse>> {
    return this.rankings.list(query);
  }
}

@ApiTags('rankings')
@ApiAuth()
@Controller('rankings')
export class MyRankingController {
  constructor(private readonly rankings: RankingsService) {}

  /**
   * 내 순위
   *
   * @remarks
   * 랭킹에서 내 한 줄. 그 기간에 푼 문제가 없으면 item 이 null 이다.
   */
  @Get('me')
  @ApiSuccessResponse(MyRankingResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  me(
    @Query() query: RankingPeriodQuery,
    @CurrentUser() user: User,
  ): Promise<MyRankingResponse> {
    return this.rankings.me(user, query.period);
  }
}
