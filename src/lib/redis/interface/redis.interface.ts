/** ttl 단위는 ms, 기본값 5분 */
export interface RedisInterface {
  // --- String ---
  set(key: string, value: any, ttl?: number): Promise<void>;
  get(key: string): Promise<string | null>;
  getObject<T>(key: string): Promise<T | null>;

  // --- Hash ---
  hSet(key: string, field: string, value: any, ttl?: number): Promise<void>;
  hGet<T>(key: string, field: string): Promise<T | null>;
  hSetObject(
    key: string,
    object: Record<string, any>,
    ttl?: number,
  ): Promise<void>;
  hGetObject<T>(key: string): Promise<T | null>;
}
