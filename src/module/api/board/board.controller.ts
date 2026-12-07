import { Controller, Get, Param, ParseEnumPipe, Query } from '@nestjs/common';
import { ApiNotFoundResponse, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiOptionalAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { OptionalUser } from '@/lib/auth/decorators/optional-user.decorator.js';
import { PageQuery } from '@/common/pagination/page.query.js';
import type { Paginated } from '@/common/pagination/paginated.js';
import {
  ApiPaginatedResponse,
  ApiSuccessResponse,
} from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { Platform } from '@/lib/prisma/generated/enums.js';
import { BoardService } from './board.service.js';
import {
  BoardQuestionDetailResponse,
  BoardQuestionResponse,
} from './type/board.response.type.js';

/**
 * 문제 Q&A 게시판 읽기. 로그인 없이 읽을 수 있고, 로그인했으면 mine 이 채워진다.
 * 쓰기는 로그인 필수라 MyBoardController 로 나눈다.
 */
@ApiTags('board')
@ApiOptionalAuth()
@Controller()
export class BoardController {
  constructor(private readonly board: BoardService) {}

  /**
   * 문제별 질문 목록
   *
   * @remarks
   * 최신순. 삭제된 질문은 살아 있는 답변이 있을 때만 자리표시(deleted: true)로 나온다.
   * 질문 수는 size=1 로 불러 pagination.total 로 센다.
   */
  @Get('problems/:platform/:externalId/questions')
  @ApiParam({ name: 'platform', enum: Platform, enumName: 'Platform' })
  @ApiParam({
    name: 'externalId',
    description: '플랫폼의 문제 식별자. leetcode: slug, programmers: 문제 번호',
    example: 'move-zeroes',
  })
  @ApiPaginatedResponse(BoardQuestionResponse)
  @ApiNotFoundResponse({ description: '없는 문제', type: ErrorResponse })
  listProblemQuestions(
    @Param('platform', new ParseEnumPipe(Platform)) platform: Platform,
    @Param('externalId') externalId: string,
    @Query() query: PageQuery,
    @OptionalUser() user: User | null,
  ): Promise<Paginated<BoardQuestionResponse>> {
    return this.board.listByProblem(
      platform,
      externalId,
      query,
      user?.id ?? null,
    );
  }

  /**
   * 최근 질문 (전체 문제)
   *
   * @remarks
   * 홈에서 쓴다. 최신순, 삭제된 질문은 나오지 않는다. 문제 링크용 problem 이 붙는다.
   */
  @Get('questions')
  @ApiPaginatedResponse(BoardQuestionResponse)
  listRecentQuestions(
    @Query() query: PageQuery,
    @OptionalUser() user: User | null,
  ): Promise<Paginated<BoardQuestionResponse>> {
    return this.board.listRecent(query, user?.id ?? null);
  }

  /**
   * 질문 상세
   *
   * @remarks
   * 답변을 모두 담는다 (채택된 답변 먼저, 그다음 오래된 순). 삭제된 질문·답변도 자리표시(deleted: true)로 나온다.
   */
  @Get('questions/:id')
  @ApiParam({ name: 'id', description: '질문 id (ULID)' })
  @ApiSuccessResponse(BoardQuestionDetailResponse)
  @ApiNotFoundResponse({ description: '없는 질문', type: ErrorResponse })
  getQuestion(
    @Param('id') id: string,
    @OptionalUser() user: User | null,
  ): Promise<BoardQuestionDetailResponse> {
    return this.board.getQuestion(id, user?.id ?? null);
  }
}
