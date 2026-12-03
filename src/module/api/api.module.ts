import { Module } from '@nestjs/common';
import { AuthModule } from '@/module/api/auth/auth.module.js';

/** 일반 사용자 API (/api) */
@Module({
  imports: [AuthModule],
})
export class ApiModule {}
