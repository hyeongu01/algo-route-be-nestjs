import { Module } from '@nestjs/common';
import { RouterModule } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from '../lib/prisma/prisma.module.js';
import { AppConfigModule } from '../config/config.module.js';
import { LoggerModule } from 'nestjs-pino';
import { loggerConfig } from '../lib/logger/logger.config.js';
import { RedisModule } from '@/lib/redis/redis.module.js';
import { AuthCoreModule } from '@/lib/auth/auth-core.module.js';
import { ApiModule } from '@/module/api/api.module.js';
import { AiApiModule } from '@/module/ai/ai-api.module.js';
import { CmsModule } from '@/module/cms/cms.module.js';
import { WebpageModule } from '@/module/webpage/webpage.module.js';
import { routes } from './app.routes.js';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    RedisModule,
    LoggerModule.forRoot(loggerConfig),
    AuthCoreModule,
    ApiModule,
    AiApiModule,
    CmsModule,
    WebpageModule,
    RouterModule.register(routes),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
