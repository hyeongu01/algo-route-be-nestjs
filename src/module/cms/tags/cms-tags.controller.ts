import {
  Body,
  Controller,
  Delete,
  Get,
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
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { CmsAuth } from '@/lib/auth/decorators/cms-auth.decorator.js';
import { CmsTagsService } from './cms-tags.service.js';
import { CreateTagBody, UpdateTagBody } from './dto/tag.body.js';
import { CmsTagResponse } from './type/cms-tag.response.type.js';

@ApiTags('cms-tags')
@CmsAuth()
@Controller('tags')
export class CmsTagsController {
  constructor(private readonly tags: CmsTagsService) {}

  /**
   * 태그 목록
   *
   * @remarks 전체 태그, 이름순. 태그별 문제 수를 함께 준다.
   */
  @Get()
  @ApiSuccessResponse(CmsTagResponse, { isArray: true })
  list(): Promise<CmsTagResponse[]> {
    return this.tags.list();
  }

  /** 태그 추가 */
  @Post()
  @ApiSuccessResponse(CmsTagResponse, { status: 201 })
  @ApiBadRequestResponse({ description: '형식이 틀림', type: ErrorResponse })
  @ApiConflictResponse({
    description: '이미 있는 slug (error.code: slug_taken)',
    type: ErrorResponse,
  })
  create(@Body() body: CreateTagBody): Promise<CmsTagResponse> {
    return this.tags.create(body);
  }

  /**
   * 태그 수정
   *
   * @remarks 보낸 필드만 바꾼다. slug 를 바꾸면 그 slug 로 걸어 둔 프론트 링크(필터)는 더 이상 맞지 않는다.
   */
  @Patch(':id')
  @ApiSuccessResponse(CmsTagResponse)
  @ApiBadRequestResponse({ description: '형식이 틀림', type: ErrorResponse })
  @ApiNotFoundResponse({ description: '없는 태그', type: ErrorResponse })
  @ApiConflictResponse({
    description: '이미 있는 slug (error.code: slug_taken)',
    type: ErrorResponse,
  })
  update(
    @Param('id') id: string,
    @Body() body: UpdateTagBody,
  ): Promise<CmsTagResponse> {
    return this.tags.update(id, body);
  }

  /**
   * 태그 삭제
   *
   * @remarks 붙어 있던 문제에서도 빠진다. 문제는 지워지지 않는다.
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '삭제됨' })
  @ApiNotFoundResponse({ description: '없는 태그', type: ErrorResponse })
  remove(@Param('id') id: string): Promise<void> {
    return this.tags.remove(id);
  }
}
