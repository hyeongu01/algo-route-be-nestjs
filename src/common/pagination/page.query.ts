import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/**
 * 페이지네이션 쿼리 (?page=1&size=20). 목록 쿼리 DTO 가 상속한다.
 * 응답은 핸들러가 Paginated 를 돌려주면 표준 응답의 pagination 에 담긴다.
 */
export class PageQuery {
  @ApiPropertyOptional({
    minimum: 1,
    default: 1,
    description: '페이지 (1부터)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 100,
    default: 20,
    description: '페이지 크기',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  size: number = 20;

  /** DB 조회용 (Prisma 의 skip, take) */
  get skip(): number {
    return (this.page - 1) * this.size;
  }

  get take(): number {
    return this.size;
  }
}
