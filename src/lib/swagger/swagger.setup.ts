import { type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ApiModule } from '@/module/api/api.module.js';
import { AiApiModule } from '@/module/ai/ai-api.module.js';
import { CmsModule } from '@/module/cms/cms.module.js';

const DOCS = [
  { path: 'api', title: '사용자 API', module: ApiModule },
  { path: 'ai', title: 'AI API', module: AiApiModule },
  { path: 'cms', title: 'CMS API', module: CmsModule },
];

/**
 * 영역마다 문서를 따로 만든다.
 * UI: /{path}/api-docs, JSON: /{path}/docs
 */
export function setupSwagger(app: INestApplication) {
  for (const { path, title, module } of DOCS) {
    const config = new DocumentBuilder()
      .setTitle(title)
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    SwaggerModule.setup(
      `${path}/api-docs`,
      app,
      () =>
        SwaggerModule.createDocument(app, config, {
          include: [module],
          deepScanRoutes: true, // 영역 모듈이 import 한 기능 모듈의 컨트롤러까지 포함
        }),
      {
        jsonDocumentUrl: `${path}/docs`,
        raw: ['json'], // YAML 문서는 만들지 않음
      },
    );
  }
}
