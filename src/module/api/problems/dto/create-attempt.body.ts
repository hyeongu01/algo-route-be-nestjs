import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AttemptResult, Language } from '@/lib/prisma/generated/enums.js';

/** 빈 문자열은 null 로 */
const trimOrNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

/** 풀이 기록 저장 */
export class CreateAttemptBody {
  @ApiProperty({
    enum: AttemptResult,
    enumName: 'AttemptResult',
    description: '플랫폼 채점 결과 (사용자가 고른 값)',
  })
  @IsEnum(AttemptResult)
  result: AttemptResult;

  @ApiProperty({ enum: Language, enumName: 'Language' })
  @IsEnum(Language)
  language: Language;

  @ApiProperty({ description: '제출한 코드', maxLength: 50000 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50000)
  code: string;

  @ApiPropertyOptional({
    description: '메모. 보내지 않으면 빈 문자열',
    maxLength: 2000,
    default: '',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  memo?: string;

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    minimum: 0,
    maximum: 86400,
    description: '풀이에 걸린 시간 (초, 최대 하루)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(86400)
  seconds?: number | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 500,
    description: '실패했을 때 막힌 지점 (예: "시간 초과"). 빈 문자열이면 null',
  })
  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(500)
  blocker?: string | null;
}
