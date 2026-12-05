import {
  Controller,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { SignInService } from '@nestjs/authentication';
import { ApiAuth } from '@/lib/auth/decorators/api-auth.decorator.js';
import { ApiNoContentResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('auth')
@ApiAuth()
@Controller('auth')
export class AuthController {
  constructor(private readonly signInService: SignInService) {}

  /**
   * 로그아웃
   *
   * @remarks 이 브라우저의 세션을 끝내고 세션 쿠키를 지운다. 다른 기기의 세션은 그대로다.
   */
  @Post('logout')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '로그아웃됨 (세션 쿠키 삭제)' })
  async logout() {
    if (!(await this.signInService.signOut())) {
      throw new UnauthorizedException();
    }
  }
}
