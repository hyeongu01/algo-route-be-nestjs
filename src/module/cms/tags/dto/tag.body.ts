import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateTagBody {
  @ApiProperty({
    description:
      '필터·URL 에 쓰는 값. 소문자·숫자와 하이픈 (예: sliding-window)',
    example: 'sliding-window',
    maxLength: 50,
  })
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
    message: 'slug 는 소문자·숫자와 하이픈 (예: sliding-window)',
  })
  slug: string;

  @ApiProperty({
    description: '화면 표시 이름',
    example: '슬라이딩 윈도우',
    maxLength: 50,
  })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name: string;
}

/** 보낸 필드만 바꾼다 */
export class UpdateTagBody extends PartialType(CreateTagBody) {}
