import { Module, ValidationPipe } from '@nestjs/common';
import {
  APP_FILTER,
  APP_INTERCEPTOR,
  APP_PIPE,
  RouterModule,
} from '@nestjs/core';
import { ResponseInterceptor } from '@/common/response/response.interceptor.js';
import { HttpExceptionFilter } from '@/common/response/http-exception.filter.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from '../lib/prisma/prisma.module.js';
import { AppConfigModule } from '../config/config.module.js';
import { LoggerModule } from 'nestjs-pino';
import { loggerConfig } from '../lib/logger/logger.config.js';
import { RedisModule } from '@/lib/redis/redis.module.js';
import { AuthCoreModule } from '@/lib/auth/auth-core.module.js';
import { WebpageModule } from '@/module/webpage/webpage.module.js';
import { apiGroups, routes } from './app.routes.js';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    RedisModule,
    LoggerModule.forRoot(loggerConfig),
    AuthCoreModule,
    ...apiGroups.map((group) => group.module),
    WebpageModule,
    RouterModule.register(routes),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // 모든 HTTP 응답을 공용 형식으로: 정상은 인터셉터, 에러는 필터
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    // 요청 DTO 검증 (class-validator). transform: 쿼리 문자열을 DTO 타입으로 변환, whitelist: 모르는 필드 제거
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({ transform: true, whitelist: true }),
    },
  ],
})
export class AppModule {}
