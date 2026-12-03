import { OAuthProfile } from '@/lib/oauth/oauth.type.js';

export interface OAuthCallbackAuth {
  getAuthUrl(redirectUri: string): Promise<string>;
  getProfile(code: string, state: string): Promise<OAuthProfile>;
}
