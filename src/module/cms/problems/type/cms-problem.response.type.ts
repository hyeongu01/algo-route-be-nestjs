import { ApiProperty } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import { Platform } from '@/lib/prisma/generated/enums.js';
import { TEMPERATURE_MAX, TEMPERATURE_MIN } from '@/lib/problem/temperature.js';
import { TagResponse } from '@/module/api/tags/type/tag.response.type.js';

export class CmsProblemListItemResponse {
  @ApiProperty({ description: '문제 id (ULID). 수정·삭제 경로에 쓴다' })
  id: string;

  @ApiProperty({ enum: Platform, enumName: 'Platform' })
  platform: Platform;

  @ApiProperty({ description: 'leetcode: slug, programmers: 문제 번호' })
  externalId: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ description: '원문 링크' })
  url: string;

  @ApiProperty({
    description: '온도 0~100',
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
  })
  temperature: number;

  @ApiProperty({ type: [TagResponse] })
  tags: TagResponse[];

  @ApiProperty({ description: 'summary 가 채워져 있음' })
  hasSummary: boolean;

  @ApiProperty({ description: 'constraints 가 채워져 있음' })
  hasConstraints: boolean;

  @ApiProperty({ description: '사용자 풀이 기록 수. 0 이 아니면 지울 수 없다' })
  attemptCount: number;

  @ApiProperty({ type: DateResponse })
  createdAt: DateResponse;

  @ApiProperty({ type: DateResponse })
  updatedAt: DateResponse;
}

export class CmsProblemDetailResponse extends CmsProblemListItemResponse {
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'AI 풀이 평가(분석)에 넣는 문제 요약. 사용자에게 노출하지 않는다. 원문 복사 금지, 풀이·힌트 금지',
  })
  summary: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'AI 풀이 평가(분석)에 넣는 입력 제한, 한 줄에 하나. 사용자에게 노출하지 않는다',
  })
  constraints: string | null;
}
