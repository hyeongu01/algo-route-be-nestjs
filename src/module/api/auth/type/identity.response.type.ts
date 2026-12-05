import { ApiProperty } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import type { UserIdentity } from '@/lib/prisma/generated/client.js';

/** 내 계정에 연동된 로그인 수단 하나 */
export class IdentityResponse {
  @ApiProperty({ description: '연동 id (해제할 때 쓴다)', example: '01JE...' })
  id: string;

  @ApiProperty({ description: '로그인 제공자', example: 'google' })
  provider: string;

  @ApiProperty({ description: '연동한 시각', type: DateResponse })
  createdAt: DateResponse;

  static from(identity: UserIdentity): IdentityResponse {
    return {
      id: identity.id,
      provider: identity.provider,
      createdAt: DateResponse.from(identity.createdAt),
    };
  }
}
