import { Module } from '@nestjs/common';

/** AI 가 호출하는 API (/ai). @nestjs/ai 의 AiModule 과 이름이 겹치지 않게 AiApiModule 로 둔다. */
@Module({
  imports: [],
})
export class AiApiModule {}
