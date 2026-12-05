import { Module } from '@nestjs/common';

/** AI 가 호출하는 API v1 (/ai/v1). @nestjs/ai 의 AiModule 과 이름이 겹치지 않게 AiApi 로 둔다. */
@Module({
  imports: [],
})
export class AiApiV1Module {}
