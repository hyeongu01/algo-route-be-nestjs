import { Module } from '@nestjs/common';
import { AuthModule } from '@/module/api/auth/auth.module.js';
import { ApiUsersModule } from '@/module/api/users/users.module.js';

/** 일반 사용자 API v1 (/api/v1) */
@Module({
  imports: [AuthModule, ApiUsersModule],
})
export class ApiV1Module {}
