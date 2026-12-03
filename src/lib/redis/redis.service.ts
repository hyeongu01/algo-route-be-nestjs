import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { redisConfig } from '@/config/namespace/redis.config.js';
import { type ConfigType } from '@nestjs/config';
import { createClient, RedisClientType } from 'redis';
import { RedisInterface } from '@/lib/redis/interface/redis.interface.js';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

const DEFAULT_TTL = 5 * 60 * 1000; // ms

@Injectable()
export class RedisService
  implements OnModuleInit, OnModuleDestroy, RedisInterface
{
  private readonly client: RedisClientType;

  constructor(
    @Inject(redisConfig.KEY)
    private readonly config: ConfigType<typeof redisConfig>,
    @InjectPinoLogger(RedisService.name) private readonly logger: PinoLogger,
  ) {
    const { host, port, username, password, tls } = config;

    this.client = createClient({
      socket: {
        host,
        port,
        ...(tls && { tls, servername: host }),
      },
      username,
      password,
    });

    this.client.on('connect', () =>
      this.logger.debug('Redis socket connected'),
    );
    this.client.on('disconnect', () => this.logger.warn('Redis Disconnected'));
    this.client.on('error', (err: Error) =>
      this.logger.error({ err }, 'Redis client error'),
    );
  }

  async onModuleInit() {
    await this.client.connect();
    await this.client.ping();
    this.logger.info(
      { host: this.config.host, port: this.config.port },
      `Redis Connected on ${this.config.host}:${this.config.port}`,
    );
  }

  /** 원자적 명령(Lua, GETDEL 등)이 필요한 곳에서 쓰는 원본 클라이언트 */
  getClient(): RedisClientType {
    return this.client;
  }

  async onModuleDestroy() {
    await this.client.close();
  }

  private parse<T>(value: string | null): T | null {
    return value === null ? null : (JSON.parse(value) as T);
  }

  // --- String ---
  async set(key: string, value: any, ttl: number = DEFAULT_TTL): Promise<void> {
    await this.client.set(key, JSON.stringify(value), {
      expiration: { type: 'PX', value: ttl },
    });
  }

  async get(key: string): Promise<string | null> {
    const rawData = await this.client.get(key);
    return this.parse<string>(rawData);
  }

  async getObject<T>(key: string): Promise<T | null> {
    return this.parse<T>(await this.client.get(key));
  }

  // --- Set ---
  // 해시는 필드가 아니라 키 전체에 TTL이 걸린다. 쓸 때마다 TTL이 다시 시작된다.
  async hSet(
    key: string,
    field: string,
    value: any,
    ttl: number = DEFAULT_TTL,
  ): Promise<void> {
    await this.client
      .multi()
      .hSet(key, field, JSON.stringify(value))
      .pExpire(key, ttl)
      .exec();
  }

  async hGet<T>(key: string, field: string): Promise<T | null> {
    return this.parse<T>(await this.client.hGet(key, field));
  }

  async hSetObject(
    key: string,
    object: Record<string, any>,
    ttl: number = DEFAULT_TTL,
  ): Promise<void> {
    await this.client.multi().hSet(key, object).pExpire(key, ttl).exec();
  }

  async hGetObject<T>(key: string): Promise<T | null> {
    const rawData = await this.client.hGetAll(key);
    return Object.keys(rawData).length === 0 ? null : (rawData as T);
  }
}
