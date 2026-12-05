import { Controller, Delete, Get, HttpCode, Param } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { IdentityService } from './identity.service.js';
import { IdentityResponse } from './type/identity.response.type.js';

/**
 * 연동된 로그인 수단 관리.
 * 연동 추가는 브라우저 이동으로 한다: GET /api/v1/auth/oidc/{provider}/login?link=true&redirectTo=/settings/account
 */
@ApiTags('auth')
@ApiAuth()
@Controller('auth/identities')
export class IdentityController {
  constructor(private readonly identities: IdentityService) {}

  /**
   * 내 계정에 연동된 로그인 수단 목록
   *
   * @remarks 연동한 순서(오래된 것부터)로 돌려준다.
   */
  @Get()
  @ApiSuccessResponse(IdentityResponse, { isArray: true })
  async list(@CurrentUser() user: User): Promise<IdentityResponse[]> {
    const identities = await this.identities.list(user.id);
    return identities.map((identity) => IdentityResponse.from(identity));
  }

  /**
   * 로그인 수단 연동 해제
   *
   * @remarks 마지막 하나는 해제할 수 없다 (로그인할 수단이 없어지므로 409).
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '해제됨' })
  @ApiNotFoundResponse({ description: '내 연동이 아님', type: ErrorResponse })
  @ApiConflictResponse({
    description: '마지막 로그인 수단은 해제할 수 없음',
    type: ErrorResponse,
  })
  async unlink(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<void> {
    await this.identities.unlink(user.id, id);
  }
}
