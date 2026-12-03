import { type Routes } from '@nestjs/core';
import { ApiModule } from '@/module/api/api.module.js';
import { AuthModule } from '@/module/api/auth/auth.module.js';
import { AiApiModule } from '@/module/ai/ai-api.module.js';
import { CmsModule } from '@/module/cms/cms.module.js';
import { WebpageModule } from '@/module/webpage/webpage.module.js';

/**
 * 영역별 경로 prefix.
 * RouterModule 은 children 에 적은 모듈의 컨트롤러에만 prefix 를 붙이므로,
 * 영역에 기능 모듈을 추가하면 여기 children 에도 추가해야 한다.
 */
export const routes: Routes = [
  { path: 'api', module: ApiModule, children: [AuthModule] },
  { path: 'ai', module: AiApiModule, children: [] },
  { path: 'cms', module: CmsModule, children: [] },
  { path: 'webpage', module: WebpageModule, children: [] },
];
