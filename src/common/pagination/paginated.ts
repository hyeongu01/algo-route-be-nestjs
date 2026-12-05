import type { PaginationResponse } from '@/common/response/api-response.type.js';

/**
 * 페이지 단위 목록 결과. 핸들러가 이걸 돌려주면 ResponseInterceptor 가
 * { ..., data: items, pagination: { page, size, total, totalPages } } 로 편다.
 * Swagger 는 @ApiPaginatedResponse(항목 타입) 으로 문서화한다.
 */
export class Paginated<T> {
  constructor(
    readonly items: T[],
    readonly page: number,
    readonly size: number,
    readonly total: number,
  ) {}

  static of<T>(
    items: T[],
    { page, size }: { page: number; size: number },
    total: number,
  ): Paginated<T> {
    return new Paginated(items, page, size, total);
  }

  get pagination(): PaginationResponse {
    return {
      page: this.page,
      size: this.size,
      total: this.total,
      totalPages: Math.ceil(this.total / this.size),
    };
  }
}
