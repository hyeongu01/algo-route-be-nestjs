import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { ErrorDetail, ErrorResponse } from './api-response.type.js';

/**
 * 모든 예외를 { statusCode, timestamp, message, error } 로 응답한다.
 * - message: Nest 예외 객체의 message
 * - HttpException 이 아닌 예외(DB 오류 등)는 내부 정보를 숨기고 500 으로 바꾼다 (로그에는 원본)
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    // HTTP 가 아닌 곳(WebSocket 등)은 각자의 처리에 맡긴다
    if (host.getType() !== 'http') throw exception;

    const { httpAdapter } = this.adapterHost;
    const response: unknown = host.switchToHttp().getResponse();
    const http =
      exception instanceof HttpException
        ? exception
        : new InternalServerErrorException();
    const statusCode = http.getStatus();

    if (statusCode >= 500) {
      this.logger.error(exception);
    }
    // 스트리밍 중 실패 등 이미 응답을 보내기 시작했으면 본문을 다시 쓸 수 없다
    if (httpAdapter.isHeadersSent(response)) return;

    const body: ErrorResponse = {
      statusCode,
      timestamp: Date.now(),
      message: http.message,
      error: toErrorDetail(http),
    };
    httpAdapter.reply(response, body, statusCode);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** HttpException 의 getResponse() 에서 프론트가 쓸 정보만 꺼낸다 */
export function toErrorDetail(exception: HttpException): ErrorDetail {
  const detail: ErrorDetail = { name: exception.constructor.name };
  const response = exception.getResponse();
  if (typeof response !== 'object' || response === null) return detail;

  const { errorCode, message, details } = response as {
    errorCode?: unknown;
    message?: unknown;
    details?: unknown;
  };
  if (typeof errorCode === 'string') detail.code = errorCode;
  if (isPlainObject(details)) {
    // 예외가 직접 담은 부가 정보 (예: AI 한도 초과의 feature, limit, resetAt)
    detail.details = details;
  } else if (Array.isArray(message)) {
    // ValidationPipe 는 항목별 메시지를 배열로 담는다
    detail.details = message.map(String);
  }
  return detail;
}
