import { setTimeout as sleep } from 'node:timers/promises';
import { fetchWithRetry } from './fetch-with-retry.js';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn() }));

const URL = 'https://example.com';
const json = (body: unknown, status = 200) => Response.json(body, { status });

describe('fetchWithRetry', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(Math, 'random').mockReturnValue(1);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.mocked(sleep).mockClear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('JSON 본문을 반환한다', async () => {
    fetchMock.mockResolvedValueOnce(json({ ok: 1 }));
    await expect(fetchWithRetry(URL)).resolves.toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['503', () => Promise.resolve(json({}, 503))],
    ['429', () => Promise.resolve(json({}, 429))],
    ['네트워크 오류', () => Promise.reject(new TypeError('fetch failed'))],
    [
      '타임아웃',
      () => Promise.reject(new DOMException('timeout', 'TimeoutError')),
    ],
  ])('%s 이후 재시도한다', async (_name, fail) => {
    fetchMock.mockImplementationOnce(fail).mockResolvedValueOnce(json('ok'));
    await expect(fetchWithRetry(URL)).resolves.toBe('ok');
  });

  it('대기 시간을 두 배씩 늘리며 5번 재시도하고 실패한다', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({}, 500)));
    await expect(fetchWithRetry(URL)).rejects.toMatchObject({ status: 500 });
    expect(fetchMock).toHaveBeenCalledTimes(6);
    expect(vi.mocked(sleep).mock.calls.map(([ms]) => ms)).toEqual([
      200, 400, 800, 1600, 3200,
    ]);
  });

  it('4xx는 재시도하지 않고 응답 본문을 에러에 담는다', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'invalid' }, 400));
    await expect(fetchWithRetry(URL)).rejects.toMatchObject({
      status: 400,
      body: '{"error":"invalid"}',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('POST는 재시도하지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 503));
    await expect(fetchWithRetry(URL, { method: 'POST' })).rejects.toMatchObject(
      { status: 503 },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('호출자가 취소하면 재시도하지 않는다', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementationOnce(() => {
      controller.abort();
      return Promise.reject(new TypeError('terminated'));
    });
    await expect(
      fetchWithRetry(URL, { signal: controller.signal }),
    ).rejects.toThrow('terminated');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
