import { type Type } from '@nestjs/common';
import { type Routes } from '@nestjs/core';
import { ApiV1Module } from '@/module/api/api-v1.module.js';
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
import { AiApiV1Module } from '@/module/ai/ai-api-v1.module.js';
import { CmsV1Module } from '@/module/cms/cms-v1.module.js';
import { CmsAuthModule } from '@/module/cms/auth/cms-auth.module.js';
import { CmsTagsModule } from '@/module/cms/tags/cms-tags.module.js';
import { CmsProblemsModule } from '@/module/cms/problems/cms-problems.module.js';
import { WebpageModule } from '@/module/webpage/webpage.module.js';

/** 영역 × 버전 하나. 경로는 /{area}/{version}, Swagger 문서도 이 단위로 나뉜다. */
export interface ApiGroup {
  area: 'api' | 'ai' | 'cms';
  version: `v${number}`;
  title: string;
  /** 이 영역·버전의 묶음 모듈 */
  module: Type;
  /**
   * prefix 를 붙일 기능 모듈.
   * RouterModule 은 children 에 적은 모듈의 컨트롤러에만 prefix 를 붙이므로,
   * 묶음 모듈에 기능 모듈을 추가하면 여기에도 추가해야 한다.
   * 모듈 하나는 경로를 하나만 가질 수 있어서, 같은 기능 모듈을 여러 버전에 넣을 수 없다.
   */
  children: Type[];
}

/**
 * 새 버전은 여기에 한 줄 추가한다 (예: { area: 'api', version: 'v2', module: ApiV2Module, ... }).
 * Nest 의 @Version 은 /v1/api/... 처럼 버전을 영역 앞에 붙이므로 쓰지 않는다.
 */
export const apiGroups: ApiGroup[] = [
  {
    area: 'api',
    version: 'v1',
    title: '사용자 API',
    module: ApiV1Module,
    children: [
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
  },
  {
    area: 'ai',
    version: 'v1',
    title: 'AI API',
    module: AiApiV1Module,
    children: [],
  },
  {
    area: 'cms',
    version: 'v1',
    title: 'CMS API',
    module: CmsV1Module,
    children: [CmsAuthModule, CmsTagsModule, CmsProblemsModule],
  },
];

export const routes: Routes = [
  ...apiGroups.map(({ area, version, module, children }) => ({
    path: `${area}/${version}`,
    module,
    children,
  })),
  { path: 'webpage', module: WebpageModule, children: [] },
];
