import { Module } from '@nestjs/common';
import { ApiUsersController } from './users.controller.js';

/** 사용자 (/api/v1/users) */
@Module({
  controllers: [ApiUsersController],
})
export class ApiUsersModule {}
