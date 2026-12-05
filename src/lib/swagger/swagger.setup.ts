import { type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { type ApiGroup } from '@/app/app.routes.js';

/**
 * 영역 × 버전마다 문서를 따로 만든다.
 * UI: /{area}/{version}/api-docs, JSON: /{area}/{version}/docs
 */
export function setupSwagger(app: INestApplication, groups: ApiGroup[]) {
  for (const { area, version, title, module } of groups) {
    const config = new DocumentBuilder()
      .setTitle(`${title} ${version}`)
      .setVersion(version)
      .addCookieAuth('__Host-sid') // 세션 쿠키 인증 (@ApiAuth)
      .build();

    SwaggerModule.setup(
      `${area}/${version}/api-docs`,
      app,
      () =>
        SwaggerModule.createDocument(app, config, {
          include: [module],
          deepScanRoutes: true, // 묶음 모듈이 import 한 기능 모듈의 컨트롤러까지 포함
        }),
      {
        jsonDocumentUrl: `${area}/${version}/docs`,
        raw: ['json'], // YAML 문서는 만들지 않음
      },
    );
  }
}
