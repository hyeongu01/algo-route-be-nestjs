import { OAuthCallbackAuth } from '@/lib/oauth/interface/oauth-callback-auth.interface.js';
import { OAuthProfile } from '@/lib/oauth/oauth.type.js';
import { fetchWithRetry } from '@/common/utils/fetch-with-retry.js';
import { oauthConfig } from '@/config/namespace/oauth.config.js';
import { Inject, UnauthorizedException } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { RedisService } from '@/lib/redis/redis.service.js';

type Discovery = {
  authorization_endpoint: string;
  token_endpoint: string;
  issuer: string;
};
const GOOGLE_DISCOVERY_URL =
  'https://accounts.google.com/.well-known/openid-configuration';

type TokenResponse = {
  access_token: string;
  expires_in: number; // access_token 의 남은 수명 (s)
  id_token: string;
  scope: string; // 공백으로 구분된 scope
  token_type: string; // 항상 Bearer 임
};

// 필요하지 않은 필드는 선언하지 않음
type GoogleIdTokenPayload = {
  // --- 인증정보 ---
  aud: string; // client_id
  exp: number; // 토큰 만료 시간 (s)
  iss: string; // discovery 의 issuer 와 동일함
  // --- 유저 정보 ---
  sub: string; // Google 의 유일 식별자
  email: string;
  email_verified: boolean;
  name: string;
  picture?: string; // 프로필 이미지 url
};

export class OauthGoogleService implements OAuthCallbackAuth {
  private cache: { data: Discovery; expiresAt: Date } | null = null;
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(
    @Inject(oauthConfig.KEY) config: ConfigType<typeof oauthConfig>,
    private readonly redisService: RedisService,
  ) {
    this.clientId = config.google.clientId;
    this.clientSecret = config.google.clientSecret;
  }

  async getAuthUrl(redirectUri: string): Promise<string> {
    const discovery = await this.getDiscovery();
    const baseUrl = discovery.authorization_endpoint;

    const params = new URLSearchParams({
      client_id: this.clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope: 'openid profile email',
      state: await this.setState(redirectUri),
    });
    return `${baseUrl}?${params.toString()}`;
  }

  async getProfile(code: string, state: string): Promise<OAuthProfile> {
    // state 검증
    const redirectUri = await this.getState(state);
    if (!redirectUri) throw new UnauthorizedException();

    // code -> token 교환
    const discovery = await this.getDiscovery();
    const tokenRes = await fetchWithRetry<TokenResponse>(
      discovery.token_endpoint,
      {
        method: 'POST',
        body: JSON.stringify({
          code,
          client_id: this.clientId,
          client_secret: this.clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      },
    );
    const payload = JSON.parse(
      Buffer.from(tokenRes.id_token.split('.')[1], 'base64url').toString(
        'utf-8',
      ),
    ) as GoogleIdTokenPayload;

    if (
      payload.iss !== discovery.issuer ||
      payload.aud !== this.clientId ||
      !payload.email_verified
    )
      throw new UnauthorizedException('사용자 인증에 실패하였습니다.');
    return {
      username: payload.name,
      email: payload.email,
    };
  }

  private async getDiscovery(): Promise<Discovery> {
    const now = new Date();
    if (this.cache && this.cache.expiresAt > now) return this.cache.data;

    const data = await fetchWithRetry<Discovery>(GOOGLE_DISCOVERY_URL);
    this.cache = { data, expiresAt: new Date(now.getTime() + 60 * 60 * 1000) }; // 한시간마다 캐시
    return data;
  }

  private genStateKey = (state: string) => `google:state:${state}`;

  private async setState(redirectUri: string): Promise<string> {
    const state = randomUUID();
    await this.redisService.set(this.genStateKey(state), redirectUri);
    return state;
  }

  private async getState(state: string): Promise<string | null> {
    return this.redisService.get(this.genStateKey(state));
  }
}
