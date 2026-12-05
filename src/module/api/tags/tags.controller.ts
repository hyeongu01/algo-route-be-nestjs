import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@/lib/auth/decorators/public.decorator.js';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { TagsService } from './tags.service.js';
import { TagWithCountResponse } from './type/tag.response.type.js';

/** 공개 API: 영역 가드를 붙이지 않는다 */
@ApiTags('tags')
@Public()
@Controller('tags')
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  /**
   * 태그 목록
   *
   * @remarks 로그인 없이 볼 수 있다. 이름순 전체 목록이며 문제 목록의 tags 필터에 slug 를 쓴다.
   */
  @Get()
  @ApiSuccessResponse(TagWithCountResponse, { isArray: true })
  list(): Promise<TagWithCountResponse[]> {
    return this.tags.list();
  }
}
