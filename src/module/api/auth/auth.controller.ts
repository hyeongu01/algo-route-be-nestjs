import {
  Controller,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { CurrentUser, SignInService } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import type { User } from '@/lib/prisma/generated/client.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly signInService: SignInService) {}

  /** 로그인한 사용자 정보. 세션이 없으면 401 */
  @Get('me')
  me(@CurrentUser() user: User) {
    const { id, email, name, picture } = user;
    return { id, email, name, picture };
  }

  /** 이 브라우저의 세션을 끝내고 쿠키를 지운다 */
  @Post('logout')
  @HttpCode(204)
  async logout() {
    if (!(await this.signInService.signOut())) {
      throw new UnauthorizedException();
    }
  }
}
