import { setTimeout as sleep } from 'node:timers/promises';

const MAX_RETRIES = 5; // 첫 시도를 제외한 재시도 횟수
const TIMEOUT = 60 * 1000; // 시도 1회당 제한 시간
const BASE_DELAY = 200;
const MAX_DELAY = 10 * 1000;

// POST, PATCH는 중복 실행될 수 있어 재시도하지 않는다
const IDEMPOTENT_METHODS = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];

export class FetchError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`HTTP 요청 실패: ${status}`);
    this.name = 'FetchError';
  }
}

/** JSON 응답을 T로 반환한다. 2xx가 아니면 FetchError를 던진다. */
export const fetchWithRetry = async <T>(
  url: string,
  options: RequestInit = {},
): Promise<T> => {
  const method = (options.method ?? 'GET').toUpperCase();
  const maxRetries = IDEMPOTENT_METHODS.includes(method) ? MAX_RETRIES : 0;

  for (let retry = 0; ; retry++) {
    try {
      return await request<T>(url, options);
    } catch (error) {
      const canRetry =
        retry < maxRetries && !options.signal?.aborted && isRetryable(error);
      if (!canRetry) throw error;

      await sleep(backoff(retry), undefined, {
        signal: options.signal ?? undefined,
      });
    }
  }
};

const request = async <T>(url: string, options: RequestInit): Promise<T> => {
  const timeout = AbortSignal.timeout(TIMEOUT);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;

  const res = await fetch(url, { ...options, signal });
  if (!res.ok) {
    throw new FetchError(res.status, await res.text().catch(() => ''));
  }
  return (await res.json()) as T;
};

const isRetryable = (error: unknown): boolean => {
  if (error instanceof FetchError) {
    return [408, 429].includes(error.status) || error.status >= 500;
  }
  // fetch는 네트워크 오류를 TypeError로, AbortSignal.timeout은 TimeoutError로 던진다
  return (
    error instanceof TypeError ||
    (error instanceof DOMException && error.name === 'TimeoutError')
  );
};

// 지수 백오프 + full jitter: 0 ~ min(MAX_DELAY, BASE_DELAY * 2^retry)
const backoff = (retry: number): number =>
  Math.random() * Math.min(MAX_DELAY, BASE_DELAY * 2 ** retry);
