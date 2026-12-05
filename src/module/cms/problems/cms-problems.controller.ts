import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Paginated } from '@/common/pagination/paginated.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import {
  ApiPaginatedResponse,
  ApiSuccessResponse,
} from '@/common/response/api-success-response.decorator.js';
import { CmsAuth } from '@/lib/auth/decorators/cms-auth.decorator.js';
import { CmsProblemsService } from './cms-problems.service.js';
import { CmsProblemListQuery } from './dto/cms-problem-list.query.js';
import { CreateProblemBody, UpdateProblemBody } from './dto/problem.body.js';
import {
  CmsProblemDetailResponse,
  CmsProblemListItemResponse,
} from './type/cms-problem.response.type.js';

const BAD_REQUEST = [
  '형식이 틀림. error.code:',
  '- invalid_external_id: 플랫폼의 식별자 형식이 아님',
  '- meta_required: 플랫폼 정보(leetcode/programmers)가 없음',
  '- meta_platform_mismatch: 다른 플랫폼의 정보를 보냄',
  '- invalid_meta: 플랫폼 정보 값이 틀림',
  '- unknown_tags: 없는 태그 slug',
].join('\n');

@ApiTags('cms-problems')
@CmsAuth()
@Controller('problems')
export class CmsProblemsController {
  constructor(private readonly problems: CmsProblemsService) {}

  /**
   * 문제 목록
   *
   * @remarks 기본은 최근 수정순. incomplete=true 로 요약·제한을 채워야 할 문제만 볼 수 있다.
   */
  @Get()
  @ApiPaginatedResponse(CmsProblemListItemResponse)
  list(
    @Query() query: CmsProblemListQuery,
  ): Promise<Paginated<CmsProblemListItemResponse>> {
    return this.problems.list(query);
  }

  /** 문제 상세 */
  @Get(':id')
  @ApiSuccessResponse(CmsProblemDetailResponse)
  @ApiNotFoundResponse({ description: '없는 문제', type: ErrorResponse })
  detail(@Param('id') id: string): Promise<CmsProblemDetailResponse> {
    return this.problems.detail(id);
  }

  /**
   * 문제 등록
   *
   * @remarks
   * 본문은 저장하지 않는다. 원문 링크는 platform, externalId 로 만든다.
   * platform 에 맞는 정보(leetcode 또는 programmers) 하나를 꼭 보낸다.
   */
  @Post()
  @ApiSuccessResponse(CmsProblemDetailResponse, { status: 201 })
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  @ApiConflictResponse({
    description:
      '같은 플랫폼·식별자의 문제가 있음 (error.code: problem_exists)',
    type: ErrorResponse,
  })
  create(@Body() body: CreateProblemBody): Promise<CmsProblemDetailResponse> {
    return this.problems.create(body);
  }

  /**
   * 문제 수정
   *
   * @remarks
   * 보낸 필드만 바꾼다. platform, externalId 는 바꿀 수 없다.
   * tags 를 보내면 태그 전체를 그 목록으로 바꾼다. summary, constraints 에 null 이나 빈 문자열을 보내면 비운다.
   */
  @Patch(':id')
  @ApiSuccessResponse(CmsProblemDetailResponse)
  @ApiBadRequestResponse({ description: BAD_REQUEST, type: ErrorResponse })
  @ApiNotFoundResponse({ description: '없는 문제', type: ErrorResponse })
  update(
    @Param('id') id: string,
    @Body() body: UpdateProblemBody,
  ): Promise<CmsProblemDetailResponse> {
    return this.problems.update(id, body);
  }

  /**
   * 문제 삭제
   *
   * @remarks 사용자 풀이 기록이 있는 문제는 지울 수 없다 (409). 기록을 지키기 위해서다.
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '삭제됨' })
  @ApiNotFoundResponse({ description: '없는 문제', type: ErrorResponse })
  @ApiConflictResponse({
    description: '풀이 기록이 있음 (error.code: problem_has_attempts)',
    type: ErrorResponse,
  })
  remove(@Param('id') id: string): Promise<void> {
    return this.problems.remove(id);
  }
}
