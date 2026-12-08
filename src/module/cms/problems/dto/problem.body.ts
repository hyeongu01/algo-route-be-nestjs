import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Platform } from '@/lib/prisma/generated/enums.js';
import { TEMPERATURE_MAX, TEMPERATURE_MIN } from '@/lib/problem/temperature.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
/** 빈 문자열은 null (지움) 로 */
const trimOrNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export class CreateProblemBody {
  @ApiProperty({ enum: Platform, enumName: 'Platform' })
  @IsEnum(Platform)
  platform: Platform;

  @ApiProperty({
    description:
      '플랫폼의 문제 식별자. leetcode: slug (move-zeroes), programmers: 문제 번호 (42576). 원문 링크는 이 값으로 만든다',
    example: 'move-zeroes',
    maxLength: 200,
  })
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  externalId: string;

  @ApiProperty({ example: 'Move Zeroes', maxLength: 200 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiProperty({
    description: '온도 0~100 (높을수록 어렵다). 우리가 정한다',
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
  })
  @IsInt()
  @Min(TEMPERATURE_MIN)
  @Max(TEMPERATURE_MAX)
  temperature: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 1000,
    description:
      'AI 풀이 평가(분석)에 넣는 문제 요약. 사용자에게 노출하지 않는다. 원문 복사 금지, 풀이·힌트 금지. 빈 문자열·null 이면 비운다',
  })
  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(1000)
  summary?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 1000,
    description:
      'AI 풀이 평가(분석)에 넣는 입력 제한, 한 줄에 하나 (예: "1 ≤ n ≤ 10^4"). 사용자에게 노출하지 않는다. 빈 문자열·null 이면 비운다',
  })
  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(1000)
  constraints?: string | null;

  @ApiPropertyOptional({
    type: [String],
    description:
      '태그 slug 목록. 있는 태그만 쓸 수 있다 (없으면 400, error.code: unknown_tags)',
    example: ['array', 'two-pointers'],
    maxItems: 20,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  tags?: string[];
}

/**
 * 보낸 필드만 바꾼다. platform, externalId 는 바꿀 수 없다 (다른 문제가 되므로 새로 만든다).
 * tags 를 보내면 태그 전체를 그 목록으로 바꾼다.
 */
export class UpdateProblemBody extends PartialType(
  OmitType(CreateProblemBody, ['platform', 'externalId'] as const),
) {}
