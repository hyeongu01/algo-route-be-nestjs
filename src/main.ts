import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module.js';
import { Logger } from 'nestjs-pino';
import { NestExpressApplication } from '@nestjs/platform-express';
import { setupSwagger } from '@/lib/swagger/swagger.setup.js';
import { type ConfigType } from '@nestjs/config';
import { corsConfig } from '@/config/namespace/cors.config.js';
import { apiGroups } from '@/app/app.routes.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  // CORS_ORIGINS 의 origin 만 허용. 비어 있으면 모든 origin 허용.
  // 세션 쿠키를 실어 보내므로(credentials) '*' 는 쓸 수 없어, 요청한 origin 을 그대로 돌려준다(true).
  const { origins } = app.get<ConfigType<typeof corsConfig>>(corsConfig.KEY);
  app.enableCors({
    origin: origins.length > 0 ? origins : true,
    credentials: true,
  });
  if (origins.length === 0) {
    app.get(Logger).warn('CORS_ORIGINS 가 비어 있어 모든 origin 을 허용합니다');
  }
  setupSwagger(app, apiGroups);
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
