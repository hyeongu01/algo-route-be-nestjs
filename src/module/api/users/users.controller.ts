import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import type { User } from '@/lib/prisma/generated/client.js';
import { CurrentUser } from '@/lib/auth/decorators/current-user.decorator.js';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { UserResponse } from './type/user.response.type.js';

@ApiTags('users')
@ApiAuth()
@Controller('users')
export class ApiUsersController {
  /** 로그인한 내 정보 */
  @Get('me')
  @ApiSuccessResponse(UserResponse)
  me(@CurrentUser() user: User): UserResponse {
    return UserResponse.fromUser(user);
  }
}
