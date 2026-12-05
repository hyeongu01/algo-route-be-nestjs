import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { RedisService } from '@/lib/redis/redis.service.js';

export type CmsMfaState = 'pending' | 'verified';

export interface CmsSession {
  id: string;
  email: string;
  mfa: CmsMfaState;
  /** 절대 만료 (epoch ms) */
  expiresAt: number;
}

/** Google 로그인 후 인증 앱 코드를 넣기까지 */
export const CMS_PENDING_TTL_MS = 10 * 60 * 1000;
/** 2차 확인을 마친 세션의 최대 수명 */
export const CMS_ABSOLUTE_TTL_MS = 12 * 60 * 60 * 1000;
/** 이 시간 동안 요청이 없으면 만료 */
export const CMS_IDLE_TTL_MS = 2 * 60 * 60 * 1000;

const KEY = (id: string) => `cms:session:${id}`;
const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

/**
 * CMS 관리자 세션 (Redis). 사용자 세션(auth:session:*)과 키·쿠키를 따로 쓴다.
 * 관리자 정보는 DB 에 없고 세션에 이메일만 둔다.
 * 쿠키에는 원본 토큰, Redis 에는 SHA-256 만 저장한다 (Redis 가 새도 쿠키를 만들 수 없음).
 */
@Injectable()
export class CmsSessionStore {
  constructor(private readonly redis: RedisService) {}

  private get client() {
    return this.redis.getClient();
  }

  async create(
    email: string,
    mfa: CmsMfaState,
  ): Promise<{ token: string; session: CmsSession }> {
    const token = randomBytes(32).toString('base64url');
    const id = sha256(token);
    const now = Date.now();
    const expiresAt =
      now + (mfa === 'pending' ? CMS_PENDING_TTL_MS : CMS_ABSOLUTE_TTL_MS);
    await this.client
      .multi()
      .hSet(KEY(id), { email, mfa, expiresAt: String(expiresAt) })
      .pExpire(KEY(id), Math.min(CMS_IDLE_TTL_MS, expiresAt - now))
      .exec();
    return { token, session: { id, email, mfa, expiresAt } };
  }

  /** 쿠키 토큰의 세션. 2차 확인을 마친 세션은 유휴 만료를 연장한다 */
  async find(token: string | undefined): Promise<CmsSession | null> {
    if (!token) return null;
    const id = sha256(token);
    const hash = await this.client.hGetAll(KEY(id));
    const expiresAt = Number(hash.expiresAt);
    const now = Date.now();
    if (!hash.email || !(expiresAt > now)) return null;
    const mfa = hash.mfa === 'verified' ? 'verified' : 'pending';
    if (mfa === 'verified') {
      // 키가 없으면 아무 일도 하지 않으므로 지워진 세션이 되살아나지 않는다
      await this.client.pExpire(
        KEY(id),
        Math.min(CMS_IDLE_TTL_MS, expiresAt - now),
      );
    }
    return { id, email: hash.email, mfa, expiresAt };
  }

  /** 지웠으면 true. 동시에 두 요청이 같은 세션을 바꾸면 하나만 true 를 받는다 */
  async delete(id: string): Promise<boolean> {
    return (await this.client.del(KEY(id))) === 1;
  }
}
