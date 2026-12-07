import { Body, Controller, Patch } from '@nestjs/common';
import { ApiBadRequestResponse, ApiTags } from '@nestjs/swagger';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { UpdateProfileBody } from './dto/update-profile.body.js';
import { UserResponse } from './type/user.response.type.js';
import { UserProfileService } from './user-profile.service.js';

@ApiTags('users')
@ApiAuth()
@Controller('users')
export class UserProfileController {
  constructor(private readonly profile: UserProfileService) {}

  /**
   * 표시 이름 변경
   *
   * @remarks 랭킹·게시판에 공개되는 이름. 앞뒤 공백을 지운 뒤 2~20자, 다른 사용자와 같아도 된다
   */
  @Patch('me')
  @ApiSuccessResponse(UserResponse)
  @ApiBadRequestResponse({
    description: '형식이 틀림 (error.details 에 항목별 메시지)',
    type: ErrorResponse,
  })
  async update(
    @Body() body: UpdateProfileBody,
    @CurrentUser() user: User,
  ): Promise<UserResponse> {
    return UserResponse.fromUser(await this.profile.update(user.id, body));
  }
}
