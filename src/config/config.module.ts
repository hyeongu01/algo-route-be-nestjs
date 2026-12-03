import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { dbConfig } from './namespace/db.config.js';
import { validate } from './env.validation.js';
import { oauthConfig } from '@/config/namespace/oauth.config.js';
import { redisConfig } from '@/config/namespace/redis.config.js';
import { authConfig } from '@/config/namespace/auth.config.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: `.env.${process.env.NODE_ENV ?? 'dev'}`,
      load: [dbConfig, oauthConfig, redisConfig, authConfig],
      validate,
    }),
  ],
})
export class AppConfigModule {}
