import {
  Controller,
  Get,
  HttpException,
  Inject,
  Param,
  Query,
  Redirect,
} from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { OidcService, Public } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { authConfig } from '@/config/namespace/auth.config.js';

/**
 * 소셜 로그인. 브라우저가 주소를 직접 이동해야 한다 (fetch 로 호출하면 안 됨).
 * 1. GET /api/auth/oidc/google/login?redirectTo=/mypage → Google 로그인 화면
 * 2. Google → GET /api/auth/oidc/google/callback → 세션 쿠키 발급 → 프론트로 이동
 */
@ApiTags('auth')
@Public()
@Controller('auth/oidc')
export class OidcController {
  constructor(
    private readonly oidc: OidcService,
    @Inject(authConfig.KEY)
    private readonly config: ConfigType<typeof authConfig>,
    @InjectPinoLogger(OidcController.name)
    private readonly logger: PinoLogger,
  ) {}

  /** redirectTo: 로그인 후 이동할 프론트 경로 ('/' 로 시작하는 상대 경로만 허용) */
  @Get(':provider/login')
  @Redirect()
  async login(
    @Param('provider') provider: string,
    @Query('redirectTo') redirectTo?: string,
  ) {
    const { url } = await this.oidc.start(provider, { redirectTo });
    return { url };
  }

  @Get(':provider/callback')
  @Redirect()
  async callback(
    @Param('provider') provider: string,
    @Query() query: Record<string, string>,
  ) {
    try {
      // state·코드 교환·ID 토큰 검증 후 세션 쿠키를 응답에 심는다
      const { url } = await this.oidc.finish(provider, query);
      return { url: this.toFrontend(url) };
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      this.logger.warn(
        { provider, status: error.getStatus(), reason: error.message },
        'OIDC login failed',
      );
      const reason = error.getStatus() === 403 ? 'not_allowed' : 'failed';
      return { url: this.toFrontend(`/login?error=${reason}`) };
    }
  }

  /** finish() 가 주는 경로는 '/' 로 시작하는 상대 경로라 프론트 주소에 붙인다 */
  private toFrontend(path: string): string {
    return new URL(path, this.config.frontendUrl).href;
  }
}
