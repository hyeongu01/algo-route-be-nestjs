import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@/lib/auth/decorators/public.decorator.js';
import { ApiSuccessResponse } from '@/common/response/api-success-response.decorator.js';
import { ProblemListItemResponse } from '@/module/api/problems/type/problem.response.type.js';
import { OnboardingService } from './onboarding.service.js';

@ApiTags('onboarding')
@Public()
@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  /**
   * 온보딩 질문 문제
   *
   * @remarks
   * 온도 구간(0~19, 20~39, 40~59, 60~79, 80~100)마다 플랫폼을 번갈아 최대 2개, 쉬운 것부터 최대 10개.
   * 같은 데이터면 항상 같은 결과라 캐시해도 된다. my 는 항상 null.
   */
  @Get('probes')
  @ApiSuccessResponse(ProblemListItemResponse, { isArray: true })
  probes(): Promise<ProblemListItemResponse[]> {
    return this.onboarding.probes();
  }
}
