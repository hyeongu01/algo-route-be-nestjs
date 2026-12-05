import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PageQuery } from '@/common/pagination/page.query.js';
import { Platform } from '@/lib/prisma/generated/enums.js';

export const CMS_PROBLEM_SORTS = [
  'updated-desc',
  'created-desc',
  'spice-asc',
  'title',
] as const;
export type CmsProblemSort = (typeof CMS_PROBLEM_SORTS)[number];

/** CMS 문제 목록 쿼리. page, size 는 PageQuery */
export class CmsProblemListQuery extends PageQuery {
  @ApiPropertyOptional({ enum: Platform, enumName: 'Platform' })
  @IsOptional()
  @IsEnum(Platform)
  platform?: Platform;

  @ApiPropertyOptional({
    description: '제목 또는 externalId 검색 (부분 일치, 대소문자 무시)',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: '이 태그(slug)가 붙은 문제만' })
  @IsOptional()
  @IsString()
  tag?: string;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'true 면 summary 나 constraints 가 빈 문제만 (채워야 할 문제)',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  incomplete?: boolean;

  @ApiPropertyOptional({ enum: CMS_PROBLEM_SORTS, default: 'updated-desc' })
  @IsOptional()
  @IsIn(CMS_PROBLEM_SORTS)
  sort: CmsProblemSort = 'updated-desc';
}
