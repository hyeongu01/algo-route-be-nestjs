import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class CmsTotpBody {
  @ApiProperty({
    description: '인증 앱(Google Authenticator 등)에 표시된 6자리 코드',
    example: '123456',
    pattern: '^\\d{6}$',
  })
  @Matches(/^\d{6}$/, { message: 'code 는 6자리 숫자' })
  code: string;
}
