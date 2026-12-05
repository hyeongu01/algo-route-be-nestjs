import { Controller, Get, Param, ParseEnumPipe, Query } from '@nestjs/common';
import { ApiNotFoundResponse, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiOptionalAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { OptionalUser } from '@/lib/auth/decorators/optional-user.decorator.js';
import {
  ApiPaginatedResponse,
  ApiSuccessResponse,
} from '@/common/response/api-success-response.decorator.js';
import type { Paginated } from '@/common/pagination/paginated.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { Platform } from '@/lib/prisma/generated/enums.js';
import { ProblemListQuery } from './dto/problem-list.query.js';
import { ProblemsService } from './problems.service.js';
import {
  ProblemDetailResponse,
  ProblemListItemResponse,
} from './type/problem.response.type.js';

@ApiTags('problems')
@ApiOptionalAuth()
@Controller('problems')
export class ProblemsController {
  constructor(private readonly problems: ProblemsService) {}

  /**
   * 문제 목록
   *
   * @remarks
   * 로그인하지 않아도 된다. 로그인했으면 문제마다 내 풀이 상태(my)가 붙고, status 로 거를 수 있다.
   */
  @Get()
  @ApiPaginatedResponse(ProblemListItemResponse)
  list(
    @Query() query: ProblemListQuery,
    @OptionalUser() user: User | null,
  ): Promise<Paginated<ProblemListItemResponse>> {
    return this.problems.list(query, user?.id ?? null);
  }

  /**
   * 문제 상세
   *
   * @remarks
   * 로그인하지 않아도 된다. 로그인했으면 내 풀이 상태와 풀이 기록(최신순)이 my 에 붙는다.
   * 프론트 경로 /problems/leetcode_move-zeroes 의 platform, externalId 로 조회한다.
   */
  @Get(':platform/:externalId')
  @ApiParam({ name: 'platform', enum: Platform, enumName: 'Platform' })
  @ApiParam({
    name: 'externalId',
    description: '플랫폼의 문제 식별자. leetcode: slug, programmers: 문제 번호',
    example: 'move-zeroes',
  })
  @ApiSuccessResponse(ProblemDetailResponse)
  @ApiNotFoundResponse({ description: '없는 문제', type: ErrorResponse })
  detail(
    @Param('platform', new ParseEnumPipe(Platform)) platform: Platform,
    @Param('externalId') externalId: string,
    @OptionalUser() user: User | null,
  ): Promise<ProblemDetailResponse> {
    return this.problems.detail(platform, externalId, user?.id ?? null);
  }
}
