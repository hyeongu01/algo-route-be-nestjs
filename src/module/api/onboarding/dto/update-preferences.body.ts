import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsOptional,
} from 'class-validator';
import { Language, Platform } from '@/lib/prisma/generated/enums.js';

export class UpdatePreferencesBody {
  @ApiProperty({
    enum: Platform,
    enumName: 'Platform',
    isArray: true,
    required: false,
    minItems: 1,
    description: '추천 대상 플랫폼. 1개 이상, 중복 불가. 생략하면 그대로',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsEnum(Platform, { each: true })
  platforms?: Platform[];

  @ApiProperty({
    enum: Language,
    enumName: 'Language',
    required: false,
    nullable: true,
    description: '풀이 화면 기본 언어. null 이면 지정 안 함, 생략하면 그대로',
  })
  @IsOptional()
  @IsEnum(Language)
  defaultLanguage?: Language | null;
}
