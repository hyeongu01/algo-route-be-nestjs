import { Module } from '@nestjs/common';
import { ApiUsersController } from './users.controller.js';
import { UserProfileController } from './user-profile.controller.js';
import { UserProfileService } from './user-profile.service.js';

/** 사용자 (/api/v1/users) */
@Module({
  controllers: [ApiUsersController, UserProfileController],
  providers: [UserProfileService],
})
export class ApiUsersModule {}
