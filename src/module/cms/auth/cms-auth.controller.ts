import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
  Redirect,
  Req,
  Res,
} from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import {
  ApiFoundResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiForbiddenResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { authConfig } from '@/config/namespace/auth.config.js';
import { corsConfig } from '@/config/namespace/cors.config.js';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { CmsAuthService } from '@/lib/auth/cms/cms-auth.service.js';
import { isCrossOriginWrite } from '@/lib/auth/cms/cms-cookie.js';
import { CmsAuth } from '@/lib/auth/decorators/cms-auth.decorator.js';
import { CurrentAdmin } from '@/lib/auth/decorators/current-admin.decorator.js';
import { Public } from '@/lib/auth/decorators/public.decorator.js';
import type { CmsAdmin } from '@/lib/auth/express-request.types.js';
import { CmsTotpBody } from './dto/cms-totp.body.js';
import { CmsAdminResponse } from './type/cms-admin.response.type.js';

/**
 * CMS 관리자 로그인. 사용자 로그인(/api/v1/auth)과 세션·쿠키가 따로다.
 * 1. 브라우저를 GET /cms/v1/auth/oidc/google/login 으로 이동 → Google 로그인
 * 2. 이메일이 ADMIN_EMAIL 이면 /cms/login/verify 로 돌아온다 (2차 확인 대기 세션, 10분)
 *    아니면 /cms/login?error=not_admin, 그 밖의 실패는 /cms/login?error=failed
 * 3. POST /cms/v1/auth/totp { code } 로 인증 앱 코드 확인 → CMS API 사용 가능 (유휴 2시간, 최대 12시간)
 */
@ApiTags('cms-auth')
@Controller('auth')
export class CmsAuthController {
  private readonly trustedOrigins: string[];

  constructor(
    private readonly cmsAuth: CmsAuthService,
    @Inject(authConfig.KEY)
    private readonly auth: ConfigType<typeof authConfig>,
    @Inject(corsConfig.KEY) cors: ConfigType<typeof corsConfig>,
  ) {
    this.trustedOrigins = [auth.frontendUrl, ...cors.origins];
  }

  /**
   * CMS 로그인 시작 (Google)
   *
   * @remarks 브라우저를 이 주소로 이동시킨다 (fetch 금지). Google 로그인 후 callback 을 거쳐 프론트로 돌아온다.
   */
  @Public()
  @Get('oidc/google/login')
  @Redirect()
  @ApiFoundResponse({
    description: 'Google 로그인 화면으로 이동 (Location 헤더)',
  })
  @ApiNotFoundResponse({
    description:
      'ADMIN_EMAIL·ADMIN_TOTP_SECRET 이 설정되지 않아 CMS 로그인이 꺼져 있음',
    type: ErrorResponse,
  })
  async login(@Req() request: Request) {
    return { url: await this.cmsAuth.startLogin(request) };
  }

  /**
   * CMS 로그인 콜백 (Google 이 호출)
   *
   * @remarks
   * 프론트에서 직접 부르지 않는다. 결과에 따라 프론트로 이동한다.
   * - /cms/login/verify: 관리자 확인됨. 인증 앱 코드를 받는 화면 (2차 확인 대기 세션 쿠키를 심음)
   * - /cms/login?error=not_admin: ADMIN_EMAIL 이 아닌 계정
   * - /cms/login?error=failed: 그 밖의 실패 (취소, 만료 등)
   */
  @Public()
  @Get('oidc/google/callback')
  @Redirect()
  @ApiFoundResponse({ description: '프론트로 이동 (Location 헤더)' })
  async callback(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Query() query: Record<string, string>,
  ) {
    const { path, cookies } = await this.cmsAuth.finishLogin(request, query);
    response.append('Set-Cookie', cookies);
    return { url: new URL(path, this.auth.frontendUrl).href };
  }

  /**
   * 인증 앱 코드 확인 (2차 확인)
   *
   * @remarks
   * Google 로그인 후 받은 대기 세션에 인증 앱 코드를 확인한다. 성공하면 세션 쿠키가 새 값으로 바뀐다.
   * 15분 안에 5번 틀리면 잠긴다 (429). 같은 코드는 한 번만 쓸 수 있다.
   */
  @Public()
  @Post('totp')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '확인됨. CMS API 를 쓸 수 있다' })
  @ApiUnauthorizedResponse({
    description:
      '대기 세션이 없거나 만료됨(error.code: login_required) 또는 코드가 틀림(error.code: invalid_code)',
    type: ErrorResponse,
  })
  @ApiTooManyRequestsResponse({
    description: '코드를 너무 많이 틀림 (error.code: too_many_attempts)',
    type: ErrorResponse,
  })
  @ApiForbiddenResponse({
    description: '다른 출처에서 보낸 요청',
    type: ErrorResponse,
  })
  async verifyTotp(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() body: CmsTotpBody,
  ): Promise<void> {
    this.assertSameOrigin(request);
    response.append(
      'Set-Cookie',
      await this.cmsAuth.verifyTotp(request, body.code),
    );
  }

  /** CMS 로그아웃 */
  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiNoContentResponse({ description: '로그아웃됨 (세션이 없어도 204)' })
  @ApiForbiddenResponse({
    description: '다른 출처에서 보낸 요청',
    type: ErrorResponse,
  })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    this.assertSameOrigin(request);
    response.append('Set-Cookie', await this.cmsAuth.logout(request));
  }

  /** 로그인한 관리자 */
  @Get('me')
  @CmsAuth()
  @ApiSuccessResponse(CmsAdminResponse)
  me(@CurrentAdmin() admin: CmsAdmin): CmsAdminResponse {
    return CmsAdminResponse.from(admin);
  }

  private assertSameOrigin(request: Request) {
    if (
      isCrossOriginWrite(request.method, request.headers, this.trustedOrigins)
    ) {
      throw new ForbiddenException('허용되지 않은 출처의 요청입니다');
    }
  }
}
