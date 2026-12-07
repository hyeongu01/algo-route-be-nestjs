import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { Platform } from '@/lib/prisma/generated/enums.js';
import { BoardService } from './board.service.js';
import {
  AcceptBoardAnswerBody,
  CreateBoardAnswerBody,
  CreateBoardQuestionBody,
  UpdateBoardAnswerBody,
  UpdateBoardQuestionBody,
} from './dto/board.body.js';
import {
  BoardAnswerResponse,
  BoardQuestionResponse,
} from './type/board.response.type.js';

const BAD_REQUEST = '형식이 틀림 (error.details 에 항목별 메시지)';
const NOT_AUTHOR = '작성자가 아님 (error.code: not_author)';
const NO_ATTEMPTS = '풀이 기록이 없음 (error.code: no_attempts)';
const POST_DELETED = '삭제된 글 (error.code: post_deleted)';
const QUESTION_NOT_FOUND = '없는 질문';
const ANSWER_NOT_FOUND = '없는 답변';

/**
 * 문제 Q&A 게시판 쓰기 (로그인 필수).
 * 읽기는 로그인이 선택이라 BoardController 로 나눈다.
 */
@ApiTags('board')
@ApiAuth()
@Controller()
export class MyBoardController {
  constructor(private readonly board: BoardService) {}

  /**
   * 질문 작성
   *
   * @remarks
   * 그 문제에 풀이 기록(통과·실패 모두)이 있어야 한다. 프론트는 문제 상세 my.attemptCount > 0 으로 미리 판단한다.
   */
  @Post('problems/:platform/:externalId/questions')
  @ApiParam({ name: 'platform', enum: Platform, enumName: 'Platform' })
  @ApiParam({
    name: 'externalId',
    description: '플랫폼의 문제 식별자. leetcode: slug, programmers: 문제 번호',
    example: 'move-zeroes',
  })
  @ApiSuccessResponse(BoardQuestionResponse, { status: 201 })
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  @ApiForbiddenResponse({ description: NO_ATTEMPTS, type: ErrorResponse })
  @ApiNotFoundResponse({ description: '없는 문제', type: ErrorResponse })
  createQuestion(
    @Param('platform', new ParseEnumPipe(Platform)) platform: Platform,
    @Param('externalId') externalId: string,
    @Body() body: CreateBoardQuestionBody,
    @CurrentUser() user: User,
  ): Promise<BoardQuestionResponse> {
    return this.board.createQuestion(platform, externalId, user.id, body);
  }

  /**
   * 질문 수정
   *
   * @remarks
   * 작성자만 할 수 있다. 보낸 필드만 바꾸고 editedAt 이 갱신된다.
   */
  @Patch('questions/:id')
  @ApiParam({ name: 'id', description: '질문 id (ULID)' })
  @ApiSuccessResponse(BoardQuestionResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  @ApiForbiddenResponse({ description: NOT_AUTHOR, type: ErrorResponse })
  @ApiNotFoundResponse({ description: QUESTION_NOT_FOUND, type: ErrorResponse })
  @ApiConflictResponse({ description: POST_DELETED, type: ErrorResponse })
  updateQuestion(
    @Param('id') id: string,
    @Body() body: UpdateBoardQuestionBody,
    @CurrentUser() user: User,
  ): Promise<BoardQuestionResponse> {
    return this.board.updateQuestion(id, user.id, body);
  }

  /**
   * 질문 삭제
   *
   * @remarks
   * 작성자만 할 수 있다. 답변이 있어도 항상 soft delete 라서 이후 조회에서 deleted: true 자리표시로 나온다.
   */
  @Delete('questions/:id')
  @HttpCode(204)
  @ApiParam({ name: 'id', description: '질문 id (ULID)' })
  @ApiNoContentResponse({ description: '삭제됨' })
  @ApiForbiddenResponse({ description: NOT_AUTHOR, type: ErrorResponse })
  @ApiNotFoundResponse({ description: QUESTION_NOT_FOUND, type: ErrorResponse })
  @ApiConflictResponse({
    description: '이미 삭제됨 (error.code: post_deleted)',
    type: ErrorResponse,
  })
  deleteQuestion(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ): Promise<void> {
    return this.board.deleteQuestion(id, user.id);
  }

  /**
   * 답변 작성
   *
   * @remarks
   * 질문이 달린 문제에 풀이 기록(통과·실패 모두)이 있어야 한다. 삭제된 질문에는 달 수 없다.
   */
  @Post('questions/:id/answers')
  @ApiParam({ name: 'id', description: '질문 id (ULID)' })
  @ApiSuccessResponse(BoardAnswerResponse, { status: 201 })
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  @ApiForbiddenResponse({ description: NO_ATTEMPTS, type: ErrorResponse })
  @ApiNotFoundResponse({ description: QUESTION_NOT_FOUND, type: ErrorResponse })
  @ApiConflictResponse({
    description: '삭제된 질문 (error.code: post_deleted)',
    type: ErrorResponse,
  })
  createAnswer(
    @Param('id') id: string,
    @Body() body: CreateBoardAnswerBody,
    @CurrentUser() user: User,
  ): Promise<BoardAnswerResponse> {
    return this.board.createAnswer(id, user.id, body);
  }

  /**
   * 답변 채택
   *
   * @remarks
   * 질문 작성자만 할 수 있다. 이 질문의 답변이어야 하고(내 답변도 가능), 다른 답변으로 바꾸거나 answerId: null 로 취소할 수 있다.
   * 질문의 editedAt 은 바뀌지 않는다.
   */
  @Put('questions/:id/accepted')
  @ApiParam({ name: 'id', description: '질문 id (ULID)' })
  @ApiSuccessResponse(BoardQuestionResponse)
  @ApiBadRequestResponse({
    description: `${BAD_REQUEST}, 또는 이 질문의 답변이 아님 (error.code: answer_not_in_question)`,
    type: ErrorResponse,
  })
  @ApiForbiddenResponse({ description: NOT_AUTHOR, type: ErrorResponse })
  @ApiNotFoundResponse({ description: QUESTION_NOT_FOUND, type: ErrorResponse })
  @ApiConflictResponse({
    description: '질문 또는 고른 답변이 삭제됨 (error.code: post_deleted)',
    type: ErrorResponse,
  })
  acceptAnswer(
    @Param('id') id: string,
    @Body() body: AcceptBoardAnswerBody,
    @CurrentUser() user: User,
  ): Promise<BoardQuestionResponse> {
    return this.board.acceptAnswer(id, user.id, body.answerId);
  }

  /**
   * 답변 수정
   *
   * @remarks
   * 작성자만 할 수 있다. 보낸 필드만 바꾸고 editedAt 이 갱신된다.
   */
  @Patch('answers/:id')
  @ApiParam({ name: 'id', description: '답변 id (ULID)' })
  @ApiSuccessResponse(BoardAnswerResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  @ApiForbiddenResponse({ description: NOT_AUTHOR, type: ErrorResponse })
  @ApiNotFoundResponse({ description: ANSWER_NOT_FOUND, type: ErrorResponse })
  @ApiConflictResponse({ description: POST_DELETED, type: ErrorResponse })
  updateAnswer(
    @Param('id') id: string,
    @Body() body: UpdateBoardAnswerBody,
    @CurrentUser() user: User,
  ): Promise<BoardAnswerResponse> {
    return this.board.updateAnswer(id, user.id, body);
  }

  /**
   * 답변 삭제
   *
   * @remarks
   * 작성자만 할 수 있다. 항상 soft delete 이고, 채택된 답변이어도 채택은 유지된다(자리표시로 보임).
   */
  @Delete('answers/:id')
  @HttpCode(204)
  @ApiParam({ name: 'id', description: '답변 id (ULID)' })
  @ApiNoContentResponse({ description: '삭제됨' })
  @ApiForbiddenResponse({ description: NOT_AUTHOR, type: ErrorResponse })
  @ApiNotFoundResponse({ description: ANSWER_NOT_FOUND, type: ErrorResponse })
  @ApiConflictResponse({
    description: '이미 삭제됨 (error.code: post_deleted)',
    type: ErrorResponse,
  })
  deleteAnswer(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ): Promise<void> {
    return this.board.deleteAnswer(id, user.id);
  }
}
