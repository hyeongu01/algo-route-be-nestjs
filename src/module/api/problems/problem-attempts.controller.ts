import { Body, Controller, Param, ParseEnumPipe, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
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
import { ProblemsService } from './problems.service.js';
import { AttemptResponse } from './type/problem.response.type.js';

/** 내 풀이 기록. 로그인 필수라 선택 인증인 ProblemsController 와 나눈다 */
@ApiTags('problems')
@ApiAuth()
@Controller('problems/:platform/:externalId/attempts')
export class ProblemAttemptsController {
  constructor(private readonly problems: ProblemsService) {}

  /**
   * 풀이 기록 저장
   *
   * @remarks
   * 저장하면 목록·상세의 my(status, attemptCount, lastAttemptedAt, attempts)에 바로 반영된다.
   */
  @Post()
  @ApiParam({ name: 'platform', enum: Platform, enumName: 'Platform' })
  @ApiParam({
    name: 'externalId',
    description: '플랫폼의 문제 식별자. leetcode: slug, programmers: 문제 번호',
    example: 'move-zeroes',
  })
  @ApiSuccessResponse(AttemptResponse, { status: 201 })
  @ApiBadRequestResponse({
    description: '형식이 틀림 (error.details 에 항목별 메시지)',
    type: ErrorResponse,
  })
  @ApiNotFoundResponse({ description: '없는 문제', type: ErrorResponse })
  create(
    @Param('platform', new ParseEnumPipe(Platform)) platform: Platform,
    @Param('externalId') externalId: string,
    @Body() body: CreateAttemptBody,
    @CurrentUser() user: User,
  ): Promise<AttemptResponse> {
    return this.problems.createAttempt(platform, externalId, user.id, body);
  }
}
