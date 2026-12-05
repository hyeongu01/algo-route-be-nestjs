import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { REDIRECT_METADATA, SSE_METADATA } from '@nestjs/common/constants.js';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';
import { RAW_RESPONSE } from './raw-response.decorator.js';
import type {
  PaginatedSuccessResponse,
  SuccessResponse,
} from './api-response.type.js';
import { Paginated } from '@/common/pagination/paginated.js';

/**
 * 정상 응답을 { statusCode, timestamp, message: 'ok', data } 로 감싼다.
 * Paginated 를 반환하면 data 에 항목 배열, pagination 에 페이지 정보를 담는다.
 * 감싸지 않는 것: @RawResponse(), @Redirect()(반환값이 이동 주소), SSE, 파일·스트림, 204.
 * 에러는 가드에서도 나므로 인터셉터가 아니라 HttpExceptionFilter 가 맡는다.
 */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http' || this.isExcluded(context)) {
      return next.handle();
    }
    const response = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(
      map((data: unknown) => {
        // 상태 코드는 핸들러 실행 전에 정해진다 (@HttpCode 포함)
        if (response.statusCode === 204 || isStream(data)) return data;
        if (data instanceof Paginated) {
          return {
            statusCode: response.statusCode,
            timestamp: Date.now(),
            message: 'ok',
            data: data.items,
            pagination: data.pagination,
          } satisfies PaginatedSuccessResponse;
        }
        return {
          statusCode: response.statusCode,
          timestamp: Date.now(),
          message: 'ok',
          data: data ?? null,
        } satisfies SuccessResponse;
      }),
    );
  }

  private isExcluded(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    return (
      this.reflector.getAllAndOverride<boolean>(RAW_RESPONSE, [
        handler,
        context.getClass(),
      ]) === true ||
      Reflect.hasMetadata(REDIRECT_METADATA, handler) ||
      Reflect.hasMetadata(SSE_METADATA, handler)
    );
  }
}

function isStream(data: unknown): boolean {
  return (
    data instanceof StreamableFile ||
    data instanceof globalThis.Response ||
    data instanceof ReadableStream ||
    (typeof data === 'object' && data !== null && Symbol.asyncIterator in data)
  );
}
