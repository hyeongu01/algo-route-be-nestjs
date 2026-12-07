import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiTags } from '@nestjs/swagger';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import {
  ApiPaginatedResponse,
  ApiSuccessResponse,
} from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import type { Paginated } from '@/common/pagination/paginated.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { MyProblemsQuery } from './dto/my-problems.query.js';
import { MyStatsQuery } from './dto/my-stats.query.js';
import { MyRecordsService } from './my-records.service.js';
import { MyProblemItemResponse } from './type/my-problem.response.type.js';
import { MyStatsResponse } from './type/my-stats.response.type.js';

const BAD_REQUEST = '형식이 틀림 (error.details 에 항목별 메시지)';

@ApiTags('users')
@ApiAuth()
@Controller('users/me')
export class MyRecordsController {
  constructor(private readonly records: MyRecordsService) {}

  /**
   * 내 풀이 기록 목록
   *
   * @remarks
   * 한 번이라도 시도한 문제를 문제당 1행으로 돌려준다. 시도하지 않은 문제는 나오지 않는다.
   * record.lastAttempt 는 대표 기록(통과한 시도 중 최신, 통과가 없으면 최신 시도)이고 code·memo 를 포함한다.
   * 한 사용자가 시도한 문제 수가 적어서 size 는 최대 100 이다. 더 필요하면 page 를 이어 받는다.
   */
  @Get('problems')
  @ApiPaginatedResponse(MyProblemItemResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  listProblems(
    @Query() query: MyProblemsQuery,
    @CurrentUser() user: User,
  ): Promise<Paginated<MyProblemItemResponse>> {
    return this.records.listProblems(user.id, query);
  }

  /**
   * 내 풀이 통계
   *
   * @remarks
   * 날짜는 모두 KST(Asia/Seoul) 기준이고, "푼 날"은 문제별 첫 통과 시각의 날짜다.
   * 같은 문제를 다시 풀어도 날짜·점수가 늘지 않는다.
   * - streak: 오늘 푼 문제가 있으면 오늘부터, 없으면 어제부터 거꾸로 이어진 날 수. 어제도 없으면 0
   * - weeklySolved: 최근 7일(오늘 포함, 달력 주 아님)에 처음 푼 문제 수
   * - score: 푼 문제마다 지금 온도 구간의 점수를 더한 값 (0~19°:1, 20~39°:2, 40~59°:3, 60~79°:5, 80°+:6). 관리자가 온도를 바꾸면 점수도 바뀐다
   * - today: 서버가 집계에 쓴 오늘(KST). daily 는 이 날까지 heatmapWeeks 주 범위
   */
  @Get('stats')
  @ApiSuccessResponse(MyStatsResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  stats(
    @Query() query: MyStatsQuery,
    @CurrentUser() user: User,
  ): Promise<MyStatsResponse> {
    return this.records.stats(user.id, query);
  }
}
