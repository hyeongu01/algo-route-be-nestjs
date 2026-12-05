import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { OidcService } from '@nestjs/authentication';
import type { Request } from 'express';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { adminConfig } from '@/config/namespace/admin.config.js';
import { RedisService } from '@/lib/redis/redis.service.js';
import {
  CMS_OIDC_PROVIDER,
  CMS_OIDC_REQUEST,
  CmsAdminIdentified,
  type CmsOidcRequest,
} from './cms-oidc.js';
import {
  CMS_ABSOLUTE_TTL_MS,
  CMS_PENDING_TTL_MS,
  type CmsSession,
  CmsSessionStore,
} from './cms-session.store.js';
import {
  clearCmsSessionCookie,
  clearOidcTxCookie,
  CMS_SESSION_COOKIE,
  cmsSessionCookie,
  readCookie,
} from './cms-cookie.js';
import { base32Decode, matchTotp } from './totp.js';

/** 프론트 CMS 화면 경로 */
export const CMS_LOGIN_PATH = '/cms/login';
export const CMS_VERIFY_PATH = '/cms/login/verify';

/** 인증 앱 코드: 15분에 5번 틀리면 잠근다 (6자리는 무작정 넣어 볼 수 있는 길이라) */
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const ATTEMPTS_KEY = 'cms:totp:attempts';
/** 마지막으로 받은 시간 단계. 같은 코드를 다시 쓰지 못하게 한다 */
const LAST_STEP_KEY = 'cms:totp:last-step';
const LAST_STEP_TTL_MS = 5 * 60 * 1000;

const ATTEMPT_SCRIPT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return n
`;
const CLAIM_STEP_SCRIPT = `
local last = tonumber(redis.call('GET', KEYS[1]))
if last and last >= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
return 1
`;

export interface CmsLoginResult {
  /** 프론트 경로 */
  path: string;
  cookies: string[];
}

/**
 * CMS 관리자 인증.
 * 1. Google 로그인 (라이브러리 OidcService, 제공자 이름 cms-google). 이메일이 ADMIN_EMAIL 과 같으면
 *    "2차 확인 대기" 세션을 준다. 사용자(User)나 사용자 세션은 만들지 않는다.
 * 2. 인증 앱 코드(TOTP, ADMIN_TOTP_SECRET)가 맞으면 세션을 새 토큰의 "확인됨" 세션으로 바꾼다.
 * CmsAuthGuard 는 "확인됨" 세션만 통과시킨다.
 */
@Injectable()
export class CmsAuthService {
  private readonly totpKey: Buffer | null;

  constructor(
    private readonly oidc: OidcService,
    private readonly sessions: CmsSessionStore,
    private readonly redis: RedisService,
    @Inject(adminConfig.KEY)
    private readonly admin: ConfigType<typeof adminConfig>,
    @InjectPinoLogger(CmsAuthService.name)
    private readonly logger: PinoLogger,
  ) {
    this.totpKey = admin.totpSecret ? base32Decode(admin.totpSecret) : null;
  }

  private get enabled(): boolean {
    return !!this.admin.email && !!this.totpKey;
  }

  /** Google 로그인 화면 주소 (OIDC 진행 상태 쿠키는 라이브러리가 응답에 심는다) */
  async startLogin(request: Request): Promise<string> {
    if (!this.enabled) {
      throw new NotFoundException('CMS 관리자가 설정되지 않았습니다');
    }
    const { url } = await this.oidc.start(CMS_OIDC_PROVIDER, {
      request: toOidcRequest(request),
    });
    return url;
  }

  /** Google 콜백. 성공·실패 모두 프론트 경로로 보낸다 */
  async finishLogin(
    request: Request,
    query: Record<string, unknown>,
  ): Promise<CmsLoginResult> {
    const fail = (error: string): CmsLoginResult => ({
      path: `${CMS_LOGIN_PATH}?error=${error}`,
      cookies: [clearOidcTxCookie()],
    });
    if (!this.enabled) return fail('failed');

    try {
      await this.oidc.finish(CMS_OIDC_PROVIDER, query, {
        request: toOidcRequest(request),
      });
      // OidcAccountLinker 가 CMS 로그인을 늘 가로채므로 여기 오면 설정이 잘못된 것
      this.logger.error('CMS login was not intercepted by the resolver');
      return fail('failed');
    } catch (error) {
      if (error instanceof CmsAdminIdentified) {
        const { email, emailVerified } = error.profile;
        if (!emailVerified || email?.toLowerCase() !== this.admin.email) {
          this.logger.warn('CMS login refused: not the admin');
          return fail('not_admin');
        }
        const { token } = await this.sessions.create(
          this.admin.email,
          'pending',
        );
        return {
          path: CMS_VERIFY_PATH,
          cookies: [
            cmsSessionCookie(token, CMS_PENDING_TTL_MS),
            clearOidcTxCookie(),
          ],
        };
      }
      if (!(error instanceof HttpException)) throw error;
      this.logger.warn(
        { status: error.getStatus(), reason: error.message },
        'CMS login failed',
      );
      return fail('failed');
    }
  }

  /** 쿠키의 CMS 세션. ADMIN_EMAIL 이 바뀌었으면 예전 세션은 버린다 */
  async currentSession(request: Request): Promise<CmsSession | null> {
    const session = await this.sessions.find(
      readCookie(request.headers, CMS_SESSION_COOKIE),
    );
    if (!session) return null;
    if (!this.enabled || session.email !== this.admin.email) {
      await this.sessions.delete(session.id);
      return null;
    }
    return session;
  }

  /** 인증 앱 코드 확인. 성공하면 새 "확인됨" 세션의 쿠키를 돌려준다 */
  async verifyTotp(request: Request, code: string): Promise<string> {
    const session = await this.currentSession(request);
    if (!session || session.mfa !== 'pending') {
      throw new UnauthorizedException({
        message: 'Google 로그인부터 다시 해야 합니다',
        errorCode: 'login_required',
      });
    }

    const client = this.redis.getClient();
    // 확인 전에 먼저 센다: 동시에 여러 번 넣어도 제한을 넘지 못한다
    const attempts = Number(
      await client.eval(ATTEMPT_SCRIPT, {
        keys: [ATTEMPTS_KEY],
        arguments: [String(LOCKOUT_MS)],
      }),
    );
    if (attempts > MAX_ATTEMPTS) {
      throw new HttpException(
        {
          message: '코드를 너무 많이 틀렸습니다. 15분 뒤에 다시 시도하세요',
          errorCode: 'too_many_attempts',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const step = matchTotp(this.totpKey!, code, Date.now());
    const claimed =
      step !== null &&
      Number(
        await client.eval(CLAIM_STEP_SCRIPT, {
          keys: [LAST_STEP_KEY],
          arguments: [String(step), String(LAST_STEP_TTL_MS)],
        }),
      ) === 1;
    if (!claimed) {
      this.logger.warn({ attempts }, 'CMS TOTP failed');
      throw new UnauthorizedException({
        message: '인증 코드가 올바르지 않습니다',
        errorCode: 'invalid_code',
      });
    }
    await client.del(ATTEMPTS_KEY);

    // 대기 세션은 버리고 새 토큰을 준다 (세션 고정 공격 방지). 동시에 두 번 성공하면 하나만 이긴다
    if (!(await this.sessions.delete(session.id))) {
      throw new UnauthorizedException({
        message: 'Google 로그인부터 다시 해야 합니다',
        errorCode: 'login_required',
      });
    }
    const { token } = await this.sessions.create(session.email, 'verified');
    this.logger.info('CMS admin signed in');
    return cmsSessionCookie(token, CMS_ABSOLUTE_TTL_MS);
  }

  /** 로그아웃: 세션을 지우고 쿠키를 비운다 */
  async logout(request: Request): Promise<string> {
    const session = await this.sessions.find(
      readCookie(request.headers, CMS_SESSION_COOKIE),
    );
    if (session) await this.sessions.delete(session.id);
    return clearCmsSessionCookie();
  }
}

function toOidcRequest(request: Request): CmsOidcRequest {
  return {
    headers: request.headers,
    method: request.method,
    [CMS_OIDC_REQUEST]: true,
  };
}
