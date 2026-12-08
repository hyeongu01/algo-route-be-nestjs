import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { AttemptDraftsService } from './attempt-drafts.service.js';
import {
  FinishAttemptBody,
  UpdateAttemptDraftBody,
} from './dto/attempt-draft.body.js';
import {
  AttemptResponse,
  CurrentAttemptResponse,
} from './type/problem.response.type.js';

const BAD_REQUEST = '형식이 틀림 (error.details 에 항목별 메시지)';

/**
 * 진행 중 풀이 (/api/v1/attempts/{id}). 시작은 POST /problems/{platform}/{externalId}/attempts/current.
 * id 는 진행 중 풀이 id 이고, 끝내면 같은 id 의 완료 기록이 된다.
 */
@ApiTags('problems')
@ApiAuth()
@ApiParam({ name: 'id', description: '진행 중 풀이 id' })
@ApiNotFoundResponse({
  description: '없는 풀이거나 내 풀이가 아님 (error.code: attempt_not_found)',
  type: ErrorResponse,
})
@ApiConflictResponse({
  description: '이미 끝난 풀이 (error.code: attempt_finished)',
  type: ErrorResponse,
})
@Controller('attempts')
export class AttemptsController {
  constructor(private readonly drafts: AttemptDraftsService) {}

  /**
   * 진행 중 풀이 저장
   *
   * @remarks 보낸 필드만 바꾼다. 진행 중인 풀이만 바꿀 수 있다 (끝난 풀이는 409).
   */
  @Patch(':id')
  @ApiSuccessResponse(CurrentAttemptResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  update(
    @Param('id') id: string,
    @Body() body: UpdateAttemptDraftBody,
    @CurrentUser() user: User,
  ): Promise<CurrentAttemptResponse> {
    return this.drafts.update(id, user.id, body);
  }

  /**
   * 풀이 끝내기
   *
   * @remarks
   * 진행 중 풀이를 같은 id 의 완료 기록으로 바꾼다 (진행 중 풀이는 사라진다).
   * 완료 기록 저장(POST /problems/{…}/attempts)과 같이 처리한다: 기록 시각은 끝낸 시각이고,
   * 통과면 태그별 숙련도·통계·랭킹에 반영된다. 응답의 id 는 AI 분석 recordId 로 쓴다.
   */
  @Post(':id/finish')
  @HttpCode(200)
  @ApiSuccessResponse(AttemptResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  finish(
    @Param('id') id: string,
    @Body() body: FinishAttemptBody,
    @CurrentUser() user: User,
  ): Promise<AttemptResponse> {
    return this.drafts.finish(id, user.id, body);
  }

  /**
   * 진행 중 풀이 버리기 ("처음부터")
   *
   * @remarks 진행 중인 풀이만 버릴 수 있다 (끝난 풀이는 409).
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '버림' })
  async discard(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ): Promise<void> {
    await this.drafts.discard(id, user.id);
  }
}
