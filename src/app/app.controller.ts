import { Controller, Get } from '@nestjs/common';
import { Public } from '@/lib/auth/decorators/public.decorator.js';
import { AppService } from './app.service.js';

@Public()
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  /**
   * 헬스체크
   *
   * @remarks 컨테이너 HEALTHCHECK 와 배포 스크립트가 쓴다. 앱은 기동할 때 DB·Redis 연결을 확인하므로 응답하면 살아 있다.
   */
  @Get('health')
  health(): string {
    return 'ok';
  }
}
