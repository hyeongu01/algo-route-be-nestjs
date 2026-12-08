import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** 정상·에러 응답 공통 필드 */
export abstract class BaseResponse {
  @ApiProperty({ description: 'HTTP 상태 코드', example: 200 })
  statusCode: number;

  @ApiProperty({
    description: '응답 시각. UTC 기준 Unix epoch 밀리초',
    type: 'integer',
    format: 'int64',
    example: 1796473800000,
  })
  timestamp: number;

  @ApiProperty({
    description: '정상이면 "ok", 에러면 예외 메시지',
    example: 'ok',
  })
  message: string;
}

/**
 * 정상 응답 (2xx).
 * data 는 여기서 Swagger 에 적지 않는다: 라우트마다 @ApiSuccessResponse(타입) 이 채운다.
 * (여기서 object 로 적으면 배열 응답과 합쳐질 때 생성된 프론트 타입이 깨진다)
 */
export class SuccessResponse<T = unknown> extends BaseResponse {
  @ApiProperty({ description: '정상이면 항상 "ok"', enum: ['ok'] })
  declare message: 'ok';

  data: T;
}

/** 목록 응답의 페이지 정보 */
export class PaginationResponse {
  @ApiProperty({ description: '현재 페이지 (1부터)', example: 1 })
  page: number;

  @ApiProperty({ description: '페이지 크기', example: 20 })
  size: number;

  @ApiProperty({ description: '조건에 맞는 전체 항목 수', example: 132 })
  total: number;

  @ApiProperty({ description: '전체 페이지 수 (항목이 없으면 0)', example: 7 })
  totalPages: number;
}

/**
 * 페이지 단위 목록의 정상 응답. data 는 배열이고 페이지 정보는 pagination 에 담긴다.
 * data 의 항목 타입은 @ApiPaginatedResponse(타입) 이 채운다.
 */
export class PaginatedSuccessResponse<T = unknown> extends SuccessResponse<
  T[]
> {
  @ApiProperty({ type: PaginationResponse })
  pagination: PaginationResponse;
}

/** 에러 정보 */
export class ErrorDetail {
  @ApiProperty({
    description: '예외 이름',
    example: 'UnauthorizedException',
  })
  name: string;

  @ApiPropertyOptional({
    description: '프론트에서 분기할 때 쓰는 에러 코드 (있을 때만)',
    example: 'missing_credentials',
  })
  code?: string;

  @ApiPropertyOptional({
    description:
      '있을 때만. 입력값 검증 실패면 항목별 메시지 배열, 예외가 부가 정보를 담았으면 객체 ' +
      '(예: AI_QUOTA_EXCEEDED 는 { feature, limit, remaining, resetAt(epoch ms) })',
    oneOf: [
      { type: 'array', items: { type: 'string' } },
      { type: 'object', additionalProperties: true },
    ],
    example: ['email must be an email'],
  })
  details?: string[] | Record<string, unknown>;
}

/** 에러 응답 (4xx, 5xx) */
export class ErrorResponse extends BaseResponse {
  @ApiProperty({ example: 401 })
  declare statusCode: number;

  @ApiProperty({ description: '예외 메시지', example: 'Unauthorized' })
  declare message: string;

  @ApiProperty({ type: ErrorDetail })
  error: ErrorDetail;
}
