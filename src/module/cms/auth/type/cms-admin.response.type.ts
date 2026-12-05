import { ApiProperty } from '@nestjs/swagger';
import type { CmsAdmin } from '@/lib/auth/express-request.types.js';

export class CmsAdminResponse {
  @ApiProperty({ description: '관리자 이메일', example: 'admin@example.com' })
  email: string;

  static from(admin: CmsAdmin): CmsAdminResponse {
    return { email: admin.email };
  }
}
