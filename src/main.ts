import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module.js';
import { Logger } from 'nestjs-pino';
import { NestExpressApplication } from '@nestjs/platform-express';
import { setupSwagger } from '@/lib/swagger/swagger.setup.js';
import { type ConfigType } from '@nestjs/config';
import { authConfig } from '@/config/namespace/auth.config.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  // 프론트가 세션 쿠키를 실어 보낼 수 있게 (fetch 의 credentials: 'include')
  const { frontendUrl } = app.get<ConfigType<typeof authConfig>>(
    authConfig.KEY,
  );
  app.enableCors({ origin: frontendUrl, credentials: true });
  setupSwagger(app);
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
