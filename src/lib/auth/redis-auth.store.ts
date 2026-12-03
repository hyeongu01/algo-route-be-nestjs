import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type MfaState,
  type OidcStateStore,
  type OidcTransaction,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { RedisService } from '@/lib/redis/redis.service.js';

const SESSION_KEY = (id: string) => `auth:session:${id}`;
const USER_SESSIONS_KEY_PREFIX = 'auth:user-sessions:';
const USER_SESSIONS_KEY = (userId: string) =>
  `${USER_SESSIONS_KEY_PREFIX}${userId}`;
const OIDC_STATE_KEY = (state: string) => `auth:oidc:${state}`;

// 세션이 있을 때만, 그리고 앞으로만 lastActiveAt 을 옮긴다.
// (읽고 쓰기를 따로 하면 로그아웃으로 지워진 세션이 다시 살아날 수 있음)
const TOUCH_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
local current = tonumber(redis.call('HGET', KEYS[1], 'lastActiveAt'))
if current and current >= tonumber(ARGV[1]) then return 0 end
redis.call('HSET', KEYS[1], 'lastActiveAt', ARGV[1])
return 1
`;

// 세션 삭제와 사용자 세션 목록 정리를 한 번에. 이 호출이 지웠으면 1.
const DELETE_SCRIPT = `
local userId = redis.call('HGET', KEYS[1], 'userId')
local deleted = redis.call('DEL', KEYS[1])
if userId then redis.call('SREM', ARGV[1] .. userId, ARGV[2]) end
return deleted
`;

/**
 * @nestjs/authentication 의 세션과 OIDC 로그인 진행 상태를 Redis 에 저장한다.
 * - 세션: auth:session:{id} 해시. 절대 만료 시각에 Redis 가 키를 지운다.
 * - 사용자별 세션 목록: auth:user-sessions:{userId} 셋 ("모든 기기에서 로그아웃" 용)
 * - OIDC state: auth:oidc:{state} 문자열. GETDEL 로 한 번만 꺼낼 수 있다.
 */
@Injectable()
export class RedisAuthStore implements SessionStore, OidcStateStore {
  constructor(
    private readonly redis: RedisService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this, oidcStates: this });
  }

  private get client() {
    return this.redis.getClient();
  }

  // --- Session ---
  async getSession(id: string): Promise<SessionRecord | undefined> {
    const hash = await this.client.hGetAll(SESSION_KEY(id));
    if (Object.keys(hash).length === 0) return undefined;
    return {
      id,
      userId: hash.userId,
      createdAt: new Date(Number(hash.createdAt)),
      expiresAt: new Date(Number(hash.expiresAt)),
      lastActiveAt: new Date(Number(hash.lastActiveAt)),
      ...(hash.mfa && { mfa: hash.mfa as MfaState }),
      ...(hash.metadata && {
        metadata: JSON.parse(hash.metadata) as Record<string, unknown>,
      }),
    };
  }

  async createSession(record: SessionRecord): Promise<void> {
    const key = SESSION_KEY(record.id);
    const userKey = USER_SESSIONS_KEY(record.userId);
    const expiresAt = record.expiresAt.getTime();

    await this.client
      .multi()
      .hSet(key, {
        userId: record.userId,
        createdAt: String(record.createdAt.getTime()),
        expiresAt: String(expiresAt),
        lastActiveAt: String(record.lastActiveAt.getTime()),
        ...(record.mfa && { mfa: record.mfa }),
        ...(record.metadata && { metadata: JSON.stringify(record.metadata) }),
      })
      .pExpireAt(key, expiresAt)
      .sAdd(userKey, record.id)
      // 목록 키는 가장 늦게 끝나는 세션에 맞춰 만료 (NX: 처음 설정, GT: 연장만)
      .pExpireAt(userKey, expiresAt, 'NX')
      .pExpireAt(userKey, expiresAt, 'GT')
      .exec();
  }

  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    await this.client.eval(TOUCH_SCRIPT, {
      keys: [SESSION_KEY(id)],
      arguments: [String(lastActiveAt.getTime())],
    });
  }

  async deleteSession(id: string): Promise<boolean> {
    const deleted = await this.client.eval(DELETE_SCRIPT, {
      keys: [SESSION_KEY(id)],
      arguments: [USER_SESSIONS_KEY_PREFIX, id],
    });
    return deleted === 1;
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const ids = await this.client.sMembers(USER_SESSIONS_KEY(userId));
    const sessions = await Promise.all(ids.map((id) => this.getSession(id)));

    // 만료로 사라진 세션은 목록에서도 정리
    const stale = ids.filter((_, i) => sessions[i] === undefined);
    if (stale.length > 0) {
      await this.client.sRem(USER_SESSIONS_KEY(userId), stale);
    }
    return sessions.filter((s): s is SessionRecord => s !== undefined);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    const userKey = USER_SESSIONS_KEY(userId);
    const ids = await this.client.sMembers(userKey);
    await this.client.del([...ids.map(SESSION_KEY), userKey]);
  }

  // --- OIDC state ---
  async saveOidcState(transaction: OidcTransaction): Promise<void> {
    // 만료 시각에 Redis 가 지우므로 오래된 로그인은 따로 정리하지 않아도 된다
    await this.client.set(
      OIDC_STATE_KEY(transaction.state),
      JSON.stringify(transaction),
      { expiration: { type: 'PXAT', value: transaction.expiresAt.getTime() } },
    );
  }

  async consumeOidcState(state: string): Promise<OidcTransaction | undefined> {
    const raw = await this.client.getDel(OIDC_STATE_KEY(state));
    if (raw === null) return undefined;
    const parsed = JSON.parse(raw) as OidcTransaction;
    return {
      ...parsed,
      createdAt: new Date(parsed.createdAt),
      expiresAt: new Date(parsed.expiresAt),
    };
  }
}
