import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiTags } from '@nestjs/swagger';
import type { Paginated } from '@/common/pagination/paginated.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import { ApiPaginatedResponse } from '@/common/response/api-success-response.decorator.js';
import { CmsAuth } from '@/lib/auth/decorators/cms-auth.decorator.js';
import { TemperatureAuditQuery } from './temperature-audit.query.js';
import { TemperatureAuditItemResponse } from './temperature-audit.response.type.js';
import { TemperatureAuditService } from './temperature-audit.service.js';

/**
 * ★ CmsProblemsController(GET problems/:id) 보다 먼저 등록해야 한다.
 * 늦게 등록하면 problems/temperature-audit 가 id='temperature-audit' 인 문제 상세로 잡힌다. (CmsProblemsModule 의 controllers 순서)
 */
@ApiTags('cms-problems')
@CmsAuth()
@Controller('problems/temperature-audit')
export class TemperatureAuditController {
  constructor(private readonly audit: TemperatureAuditService) {}

  /**
   * 체감 온도 감사
   *
   * @remarks
   * 문제마다 사용자 투표(덜 뜨거웠다·적당·더 뜨거웠다)를 모아 온도 조정을 제안한다. 투표가 없는 문제도 insufficient 로 나온다.
   * 정렬: 조정이 필요한 것(raise, lower) → ok → insufficient, 그 안에서 |skew| 큰 순.
   */
  @Get()
  @ApiPaginatedResponse(TemperatureAuditItemResponse)
  @ApiBadRequestResponse({
    description: '형식이 틀림 (error.details 에 항목별 메시지)',
    type: ErrorResponse,
  })
  list(
    @Query() query: TemperatureAuditQuery,
  ): Promise<Paginated<TemperatureAuditItemResponse>> {
    return this.audit.list(query);
  }
}
