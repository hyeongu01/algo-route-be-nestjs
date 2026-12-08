import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Language } from '@/lib/prisma/generated/enums.js';
import { CreateAttemptBody } from './create-attempt.body.js';

/** 진행 중 풀이 저장. 보낸 필드만 바꾼다 */
export class UpdateAttemptDraftBody {
  @ApiPropertyOptional({ enum: Language, enumName: 'Language' })
  @IsOptional()
  @IsEnum(Language)
  language?: Language;

  @ApiPropertyOptional({
    description: '작성 중인 코드 (빈 문자열 가능)',
    maxLength: 50000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50000)
  code?: string;

  @ApiPropertyOptional({ description: '메모', maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  memo?: string;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 0,
    maximum: 86400,
    description: '지금까지 걸린 시간 (초, 최대 하루)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(86400)
  seconds?: number;
}

/** 진행 중 풀이 끝내기. 완료 기록 저장(POST /problems/{…}/attempts)과 같은 내용 */
export class FinishAttemptBody extends CreateAttemptBody {}
