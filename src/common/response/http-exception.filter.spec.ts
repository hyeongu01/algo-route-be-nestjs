import {
  type ArgumentsHost,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { HttpExceptionFilter } from './http-exception.filter.js';

function setup({ headersSent = false } = {}) {
  const reply = vi.fn();
  const adapterHost = {
    httpAdapter: { reply, isHeadersSent: () => headersSent },
  } as unknown as HttpAdapterHost;
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({ getResponse: () => ({}) }),
  } as unknown as ArgumentsHost;
  const filter = new HttpExceptionFilter(adapterHost);
  const body = (exception: unknown) => {
    filter.catch(exception, host);
    return reply.mock.calls[0]?.[1];
  };
  return { body, reply };
}

describe('HttpExceptionFilter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T12:30:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('statusCode, timestamp, 예외 message, error 로 응답한다', () => {
    const { body, reply } = setup();
    expect(
      body(new ConflictException('마지막 로그인 수단은 해제할 수 없습니다')),
    ).toEqual({
      statusCode: 409,
      timestamp: Date.parse('2026-12-05T12:30:00Z'),
      message: '마지막 로그인 수단은 해제할 수 없습니다',
      error: { name: 'ConflictException' },
    });
    expect(reply.mock.calls[0][2]).toBe(409);
  });

  it('기본 메시지 예외도 Nest 의 message 를 쓴다', () => {
    expect(setup().body(new NotFoundException())).toMatchObject({
      statusCode: 404,
      message: 'Not Found',
    });
  });

  it('errorCode 는 error.code 로', () => {
    const exception = new UnauthorizedException({
      message: 'Unauthorized',
      errorCode: 'missing_credentials',
    });
    expect(setup().body(exception).error).toEqual({
      name: 'UnauthorizedException',
      code: 'missing_credentials',
    });
  });

  it('검증 실패 메시지 배열은 error.details 로', () => {
    const exception = new BadRequestException(['email must be an email']);
    expect(setup().body(exception).error).toEqual({
      name: 'BadRequestException',
      details: ['email must be an email'],
    });
  });

  it('예외가 담은 details 객체는 error.details 로', () => {
    const details = { feature: 'recommend', limit: 5, remaining: 0 };
    const exception = new HttpException(
      { message: '한도 초과', errorCode: 'AI_QUOTA_EXCEEDED', details },
      HttpStatus.TOO_MANY_REQUESTS,
    );
    expect(setup().body(exception).error).toEqual({
      name: 'HttpException',
      code: 'AI_QUOTA_EXCEEDED',
      details,
    });
  });

  it('HttpException 이 아니면 내부 정보를 숨기고 500', () => {
    const body = setup().body(new Error('connection refused: 10.0.0.1'));
    expect(body).toMatchObject({
      statusCode: 500,
      message: 'Internal Server Error',
      error: { name: 'InternalServerErrorException' },
    });
    expect(JSON.stringify(body)).not.toContain('10.0.0.1');
  });

  it('이미 응답을 보내기 시작했으면 다시 쓰지 않는다', () => {
    const { body, reply } = setup({ headersSent: true });
    body(new NotFoundException());
    expect(reply).not.toHaveBeenCalled();
  });
});
