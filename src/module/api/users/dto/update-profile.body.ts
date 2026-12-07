import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length, Matches } from 'class-validator';

export class UpdateProfileBody {
  @ApiProperty({
    minLength: 2,
    maxLength: 20,
    example: '알고리즘러',
    description:
      '표시 이름. 앞뒤 공백은 지운 뒤 2~20자. 다른 사용자와 같아도 된다',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 20)
  @Matches(/^[^\p{Cc}]*$/u, {
    message: 'name must not contain control characters',
  })
  name: string;
}
