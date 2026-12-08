import { Module } from '@nestjs/common';
import { AuthModule } from '@/module/api/auth/auth.module.js';
import { ApiUsersModule } from '@/module/api/users/users.module.js';
import { ProblemsModule } from '@/module/api/problems/problems.module.js';
import { TagsModule } from '@/module/api/tags/tags.module.js';
import { OnboardingModule } from '@/module/api/onboarding/onboarding.module.js';
import { MyRecordsModule } from '@/module/api/my-records/my-records.module.js';
import { BoardModule } from '@/module/api/board/board.module.js';
import { RankingsModule } from '@/module/api/rankings/rankings.module.js';
import { AiFeaturesModule } from '@/module/api/ai-features/ai-features.module.js';
import { TagLevelsModule } from '@/module/api/tag-levels/tag-levels.module.js';

/** 일반 사용자 API v1 (/api/v1) */
@Module({
  imports: [
    AuthModule,
    ApiUsersModule,
    ProblemsModule,
    TagsModule,
    OnboardingModule,
    MyRecordsModule,
    BoardModule,
    RankingsModule,
    AiFeaturesModule,
    TagLevelsModule,
  ],
})
export class ApiV1Module {}
