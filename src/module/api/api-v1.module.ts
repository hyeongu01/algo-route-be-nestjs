import { Module } from '@nestjs/common';
import { AuthModule } from '@/module/api/auth/auth.module.js';
import { ApiUsersModule } from '@/module/api/users/users.module.js';
import { ProblemsModule } from '@/module/api/problems/problems.module.js';
import { TagsModule } from '@/module/api/tags/tags.module.js';
import { MyRecordsModule } from '@/module/api/my-records/my-records.module.js';
import { RankingsModule } from '@/module/api/rankings/rankings.module.js';

/** 일반 사용자 API v1 (/api/v1) */
@Module({
  imports: [
    AuthModule,
    ApiUsersModule,
    ProblemsModule,
    TagsModule,
    MyRecordsModule,
    RankingsModule,
  ],
})
export class ApiV1Module {}
