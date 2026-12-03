import { Module } from '@nestjs/common';
import { WebpageController } from './webpage.controller.js';

/** 개발용 HTML 페이지 (/webpage). Swagger 문서에는 나오지 않는다 */
@Module({
  controllers: [WebpageController],
})
export class WebpageModule {}
