import { type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { type ApiGroup } from '@/app/app.routes.js';
import { CMS_COOKIE_AUTH } from '@/lib/auth/decorators/cms-auth.decorator.js';
import { CMS_SESSION_COOKIE } from '@/lib/auth/cms/cms-cookie.js';

/**
 * 영역 × 버전마다 문서를 따로 만든다.
 * UI: /{area}/{version}/api-docs, JSON: /{area}/{version}/docs
 */
export function setupSwagger(app: INestApplication, groups: ApiGroup[]) {
  for (const { area, version, title, module } of groups) {
    const builder = new DocumentBuilder()
      .setTitle(`${title} ${version}`)
      .setVersion(version);
    // 영역마다 세션 쿠키가 다르다
    const config = (
      area === 'cms'
        ? builder.addCookieAuth(CMS_SESSION_COOKIE, undefined, CMS_COOKIE_AUTH) // @CmsAuth
        : builder.addCookieAuth('__Host-sid')
    ) // @ApiAuth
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
