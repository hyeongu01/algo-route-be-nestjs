import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Platform } from '@/lib/prisma/generated/enums.js';

export class OnboardingAnswerBody {
  @ApiProperty({ enum: Platform, enumName: 'Platform' })
  @IsEnum(Platform)
  platform: Platform;

  @ApiProperty({
    description: '플랫폼의 문제 식별자',
    example: 'move-zeroes',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  externalId: string;

  @ApiProperty({ description: 'true: 쉬워요, false: 쉽지 않아요' })
  @IsBoolean()
  easy: boolean;
}

export class OnboardingBody {
  @ApiProperty({
    type: [OnboardingAnswerBody],
    minItems: 1,
    maxItems: 20,
    description:
      '같은 문제가 여러 번 오면 마지막 답을 쓴다. 없는 문제는 무시한다',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => OnboardingAnswerBody)
  answers: OnboardingAnswerBody[];
}
