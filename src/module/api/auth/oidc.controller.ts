import {
  Controller,
  Get,
  HttpException,
  Inject,
  NotFoundException,
  Param,
  Query,
  Redirect,
} from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { OidcService } from '@nestjs/authentication';
import { Public } from '@/lib/auth/decorators/public.decorator.js';
import {
  ApiForbiddenResponse,
  ApiFoundResponse,
  ApiNotFoundResponse,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ErrorResponse } from '@/common/response/api-response.type.js';
import { OidcRejectedError } from '@/lib/auth/oidc-rejected.error.js';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { authConfig } from '@/config/namespace/auth.config.js';

/**
 * 소셜 로그인. 브라우저가 주소를 직접 이동해야 한다 (fetch 로 호출하면 안 됨).
 * 1. GET /api/v1/auth/oidc/google/login?redirectTo=/mypage → Google 로그인 화면
 * 2. Google → GET /api/v1/auth/oidc/google/callback → 세션 쿠키 발급 → 프론트로 이동
 *
 * 연동(로그인한 상태에서 다른 계정 추가): login 에 ?link=true. 세션은 그대로 두고 계정만 추가한다.
 *
 * 실패하면 프론트로 ?error={코드} 를 붙여 보낸다.
 * - /login?error=email_taken   같은 이메일로 이미 가입됨 (기존 수단으로 로그인 후 연동)
 * - /login?error=not_allowed   제공자가 인증하지 않은 이메일 등
 * - /login?error=failed        그 밖의 실패 (state 만료, 취소 등)
 * - /settings/account?error=already_linked  연동하려는 계정이 다른 사용자에 연결됨
 */
/** 사용자 로그인에 쓰는 제공자. cms-google 은 CMS 전용이라 여기서 받지 않는다 */
const USER_PROVIDERS = new Set(['google']);

function assertUserProvider(provider: string) {
  if (!USER_PROVIDERS.has(provider)) {
    throw new NotFoundException('설정되지 않은 제공자');
  }
}

@ApiTags('auth')
@ApiParam({ name: 'provider', description: '로그인 제공자', enum: ['google'] })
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

  /**
   * 소셜 로그인·연동 시작
   *
   * @remarks
   * 브라우저를 이 주소로 이동시킨다 (fetch 금지). 제공자 로그인 화면으로 302 이동하고,
   * 끝나면 callback 을 거쳐 프론트로 돌아온다 (FRONTEND_URL + redirectTo).
   * redirectTo 규칙은 쿼리 설명 참고. 검사는 @nestjs/authentication 의 safeRedirectPath 가 한다.
   */
  @Get(':provider/login')
  @Redirect()
  @ApiFoundResponse({
    description: '제공자 로그인 화면으로 이동 (Location 헤더)',
    headers: {
      Location: { description: '제공자 인증 URL', schema: { type: 'string' } },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'link=true 인데 로그인 세션이 없음',
    type: ErrorResponse,
  })
  @ApiForbiddenResponse({
    description:
      'link=true 를 다른 사이트에서 시작함 (Sec-Fetch-Site: cross-site). 연동은 우리 프론트에서만 시작할 수 있다',
    type: ErrorResponse,
  })
  @ApiNotFoundResponse({
    description: '설정되지 않은 제공자',
    type: ErrorResponse,
  })
  @ApiQuery({
    name: 'redirectTo',
    required: false,
    example: '/onboarding',
    description: [
      '로그인(또는 연동) 후 이동할 프론트 경로. FRONTEND_URL 에 붙여 이동한다. 생략하면 /.',
      '허용 규칙 (열린 리다이렉트 방지):',
      "- '/' 로 시작하는 같은 사이트 경로만 (예: /onboarding, /problems/1?tab=memo)",
      "- '//' 로 시작하면 안 됨 (//evil.com), 절대 URL 안 됨 (https://example.com/)",
      "- '\\' 를 포함하면 안 됨",
      '- 출력 가능한 ASCII 만 (공백·한글 등은 퍼센트 인코딩: /a%20b)',
      '- 최대 2,048자',
      '허용되지 않는 값이면 400 이 아니라 무시하고 / 로 대체한다 (login 은 그대로 302).',
      'link=true 일 때도 같은 규칙이다.',
    ].join('\n'),
  })
  @ApiQuery({
    name: 'link',
    required: false,
    enum: ['true'],
    description:
      '로그인한 사용자가 이 계정을 연동할 때 true. 세션이 없으면 401, 다른 사이트에서 시작하면 403. 성공하면 세션은 그대로이고 redirectTo 로 돌아간다',
  })
  async login(
    @Param('provider') provider: string,
    @Query('redirectTo') redirectTo?: string,
    @Query('link') link?: string,
  ) {
    assertUserProvider(provider);
    const { url } = await this.oidc.start(provider, {
      redirectTo,
      link: link === 'true',
    });
    return { url };
  }

  /**
   * 소셜 로그인 콜백 (제공자가 호출)
   *
   * @remarks
   * 프론트에서 직접 부르지 않는다. 제공자가 브라우저를 여기로 돌려보내면 세션 쿠키를 심고
   * 프론트로 302 이동한다. 실패해도 JSON 이 아니라 프론트의 오류 경로로 이동한다.
   */
  @Get(':provider/callback')
  @Redirect()
  @ApiFoundResponse({
    description: [
      '프론트로 이동 (Location 헤더).',
      '- 성공: login 의 redirectTo (없으면 /)',
      '- /login?error=email_taken: 같은 이메일로 이미 가입됨 (기존 수단으로 로그인 후 연동)',
      '- /login?error=not_allowed: 제공자가 인증하지 않은 이메일 등',
      '- /login?error=failed: 그 밖의 실패 (state 만료, 취소 등)',
      '- /settings/account?error=already_linked: 연동하려는 계정이 다른 사용자에 연결됨',
    ].join('\n'),
    headers: {
      Location: { description: '프론트 주소', schema: { type: 'string' } },
    },
  })
  async callback(
    @Param('provider') provider: string,
    @Query() query: Record<string, string>,
  ) {
    try {
      assertUserProvider(provider);
      // state·코드 교환·ID 토큰 검증 후 세션 쿠키를 응답에 심는다
      const { url } = await this.oidc.finish(provider, query);
      return { url: this.toFrontend(url) };
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      this.logger.warn(
        { provider, status: error.getStatus(), reason: error.message },
        'OIDC login failed',
      );
      return { url: this.toFrontend(errorPath(error)) };
    }
  }

  /** finish() 가 주는 경로는 '/' 로 시작하는 상대 경로라 프론트 주소에 붙인다 */
  private toFrontend(path: string): string {
    return new URL(path, this.config.frontendUrl).href;
  }
}

/**
 * 실패 사유별로 프론트 어디로 보낼지.
 * 실패하면 라이브러리가 login 의 redirectTo 를 돌려주지 않아 경로를 고정한다.
 * 연동 실패는 연동을 시작한 화면(/settings/account)으로 보낸다.
 */
export function errorPath(error: HttpException): string {
  if (error instanceof OidcRejectedError) {
    return error.reason === 'already_linked'
      ? '/settings/account?error=already_linked'
      : `/login?error=${error.reason}`;
  }
  return `/login?error=${error.getStatus() === 403 ? 'not_allowed' : 'failed'}`;
}
