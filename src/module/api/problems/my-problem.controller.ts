import {
  Body,
  Controller,
  Param,
  ParseEnumPipe,
  Post,
  Put,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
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
import { CreateAttemptBody } from './dto/create-attempt.body.js';
import { TemperatureVoteBody } from './dto/temperature-vote.body.js';
import { AttemptDraftsService } from './attempt-drafts.service.js';
import { ProblemsService } from './problems.service.js';
import {
  AttemptResponse,
  CurrentAttemptResponse,
  TemperatureVoteResponse,
} from './type/problem.response.type.js';

const BAD_REQUEST = '형식이 틀림 (error.details 에 항목별 메시지)';

/**
 * 문제에 대한 내 기록 (풀이 기록, 체감 온도 투표).
 * 로그인 필수라 선택 인증인 ProblemsController 와 나눈다.
 */
@ApiTags('problems')
@ApiAuth()
@ApiParam({ name: 'platform', enum: Platform, enumName: 'Platform' })
@ApiParam({
  name: 'externalId',
  description: '플랫폼의 문제 식별자. leetcode: slug, programmers: 문제 번호',
  example: 'move-zeroes',
})
@ApiNotFoundResponse({ description: '없는 문제', type: ErrorResponse })
@Controller('problems/:platform/:externalId')
export class MyProblemController {
  constructor(
    private readonly problems: ProblemsService,
    private readonly drafts: AttemptDraftsService,
  ) {}

  /**
   * 풀이 시작 (진행 중 풀이)
   *
   * @remarks
   * 진행 중 풀이를 만든다. 이미 있으면 그걸 그대로 200 으로 준다 (새로 만들면 201).
   * 문제당 하나이고, 언어는 설정의 기본 언어로 시작한다.
   * 저장은 PATCH /attempts/{id}, 끝내기는 POST /attempts/{id}/finish, 버리기는 DELETE /attempts/{id}.
   * 진행 중 풀이는 목록·상세의 my.status(in_progress)와 상세의 my.currentAttempt 에 나온다.
   */
  @Post('attempts/current')
  @ApiSuccessResponse(CurrentAttemptResponse, {
    description: '이미 진행 중인 풀이가 있음',
  })
  @ApiSuccessResponse(CurrentAttemptResponse, {
    status: 201,
    description: '새로 시작함',
  })
  async startAttempt(
    @Param('platform', new ParseEnumPipe(Platform)) platform: Platform,
    @Param('externalId') externalId: string,
    @CurrentUser() user: User,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CurrentAttemptResponse> {
    const { draft, created } = await this.drafts.start(
      platform,
      externalId,
      user.id,
    );
    res.status(created ? 201 : 200);
    return draft;
  }

  /**
   * 풀이 기록 저장 (바로 완료)
   *
   * @remarks
   * 진행 중 풀이 없이 완료 기록을 바로 남긴다. 진행 중 풀이가 있어도 건드리지 않는다.
   * 저장하면 목록·상세의 my(status, attemptCount, lastAttemptedAt, attempts)에 바로 반영된다.
   */
  @Post('attempts')
  @ApiSuccessResponse(AttemptResponse, { status: 201 })
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  createAttempt(
    @Param('platform', new ParseEnumPipe(Platform)) platform: Platform,
    @Param('externalId') externalId: string,
    @Body() body: CreateAttemptBody,
    @CurrentUser() user: User,
  ): Promise<AttemptResponse> {
    return this.problems.createAttempt(platform, externalId, user.id, body);
  }

  /**
   * 체감 온도 투표
   *
   * @remarks
   * 풀이 기록(통과·실패 모두)이 있는 문제에만 투표할 수 있다. 다시 보내면 덮어쓴다.
   * 투표하면 목록·상세의 my.myVote 에 바로 반영된다.
   */
  @Put('temperature-vote')
  @ApiSuccessResponse(TemperatureVoteResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  @ApiForbiddenResponse({
    description: '풀이 기록이 없음 (error.code: no_attempts)',
    type: ErrorResponse,
  })
  voteTemperature(
    @Param('platform', new ParseEnumPipe(Platform)) platform: Platform,
    @Param('externalId') externalId: string,
    @Body() body: TemperatureVoteBody,
    @CurrentUser() user: User,
  ): Promise<TemperatureVoteResponse> {
    return this.problems.voteTemperature(
      platform,
      externalId,
      user.id,
      body.vote,
    );
  }
}
