import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Platform } from '@/lib/prisma/generated/enums.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
/** 빈 문자열은 null (지움) 로 */
const trimOrNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export class LeetcodeMetaBody {
  @ApiProperty({ description: '화면 번호 (283. Move Zeroes)', minimum: 1 })
  @IsInt()
  @Min(1)
  questionId: number;

  @ApiProperty({ enum: ['easy', 'medium', 'hard'] })
  @IsIn(['easy', 'medium', 'hard'])
  difficulty: 'easy' | 'medium' | 'hard';

  @ApiProperty({ description: '유료(Premium) 문제' })
  @IsBoolean()
  isPaidOnly: boolean;
}

export class ProgrammersMetaBody {
  @ApiProperty({ description: 'Lv.0 ~ Lv.5', minimum: 0, maximum: 5 })
  @IsInt()
  @Min(0)
  @Max(5)
  level: number;

  @ApiPropertyOptional({ description: '분류', example: '해시', maxLength: 50 })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;
}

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

  @ApiProperty({ description: '맵기 1~5', minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  spice: number;

  @ApiPropertyOptional({
    type: LeetcodeMetaBody,
    description: 'platform 이 leetcode 면 필수, 아니면 보내지 않는다',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => LeetcodeMetaBody)
  leetcode?: LeetcodeMetaBody;

  @ApiPropertyOptional({
    type: ProgrammersMetaBody,
    description: 'platform 이 programmers 면 필수, 아니면 보내지 않는다',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ProgrammersMetaBody)
  programmers?: ProgrammersMetaBody;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 1000,
    description:
      '우리가 쓴 문제 요약 (원문 복사 금지). AI 평가 문맥. 빈 문자열·null 이면 비운다',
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
      '입력 제한, 한 줄에 하나 (예: "1 ≤ n ≤ 10^4"). 빈 문자열·null 이면 비운다',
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
