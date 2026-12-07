import {
  Body,
  Controller,
  Param,
  ParseEnumPipe,
  Post,
  Put,
} from '@nestjs/common';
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
import { ProblemsService } from './problems.service.js';
import {
  AttemptResponse,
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
  constructor(private readonly problems: ProblemsService) {}

  /**
   * 풀이 기록 저장
   *
   * @remarks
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
