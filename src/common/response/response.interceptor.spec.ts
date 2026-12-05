import {
  type CallHandler,
  type ExecutionContext,
  Redirect,
  StreamableFile,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import { ResponseInterceptor } from './response.interceptor.js';
import { RawResponse } from './raw-response.decorator.js';
import { Paginated } from '@/common/pagination/paginated.js';

class TestController {
  plain() {}
  @RawResponse()
  raw() {}
  @Redirect()
  redirect() {}
}

function run(handler: keyof TestController, value: unknown, statusCode = 200) {
  const context = {
    getType: () => 'http',
    getHandler: () => TestController.prototype[handler],
    getClass: () => TestController,
    switchToHttp: () => ({ getResponse: () => ({ statusCode }) }),
  } as unknown as ExecutionContext;
  const next: CallHandler = { handle: () => of(value) };
  return lastValueFrom(
    new ResponseInterceptor(new Reflector()).intercept(context, next),
  );
}

describe('ResponseInterceptor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T12:30:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('정상 응답을 statusCode, timestamp, message: ok, data 로 감싼다', async () => {
    await expect(run('plain', { id: 1 }, 201)).resolves.toEqual({
      statusCode: 201,
      timestamp: Date.parse('2026-12-05T12:30:00Z'),
      message: 'ok',
      data: { id: 1 },
    });
  });

  it('배열도 data 에 그대로 담는다', async () => {
    await expect(run('plain', [1, 2])).resolves.toMatchObject({ data: [1, 2] });
  });

  it('반환값이 없으면 data 는 null', async () => {
    await expect(run('plain', undefined)).resolves.toMatchObject({
      data: null,
    });
  });

  it.each([
    ['@RawResponse()', 'raw' as const, '<html></html>', 200],
    ['@Redirect()', 'redirect' as const, { url: '/x' }, 302],
    ['204', 'plain' as const, undefined, 204],
  ])('%s 는 감싸지 않는다', async (_, handler, value, status) => {
    await expect(run(handler, value, status)).resolves.toBe(value);
  });

  it('파일 응답은 감싸지 않는다', async () => {
    const file = new StreamableFile(Buffer.from('x'));
    await expect(run('plain', file)).resolves.toBe(file);
  });

  it('Paginated 는 data 에 항목 배열, pagination 에 페이지 정보를 담는다', async () => {
    const result = await run(
      'plain',
      Paginated.of([{ id: 1 }], { page: 2, size: 1 }, 3),
    );
    expect(result).toEqual({
      statusCode: 200,
      timestamp: Date.parse('2026-12-05T12:30:00Z'),
      message: 'ok',
      data: [{ id: 1 }],
      pagination: { page: 2, size: 1, total: 3, totalPages: 3 },
    });
  });
});
