import { ApiProperty } from '@nestjs/swagger';
import { Platform } from '@/lib/prisma/generated/enums.js';
import {
  MIN_VOTES,
  SKEW_THRESHOLD,
  TEMPERATURE_VERDICTS,
  type TemperatureVerdict,
} from './temperature-judge.js';
import { TEMPERATURE_MAX, TEMPERATURE_MIN } from '@/lib/problem/temperature.js';

export class TemperatureVoteCountsResponse {
  @ApiProperty({ type: 'integer', description: '덜 뜨거웠다' })
  easier: number;

  @ApiProperty({ type: 'integer', description: '적당했다' })
  fit: number;

  @ApiProperty({ type: 'integer', description: '더 뜨거웠다' })
  harder: number;

  @ApiProperty({ type: 'integer', description: '전체 투표 수' })
  total: number;
}

export class TemperatureAuditItemResponse {
  @ApiProperty({ description: '문제 id (ULID)' })
  id: string;

  @ApiProperty({ enum: Platform, enumName: 'Platform' })
  platform: Platform;

  @ApiProperty({ description: 'leetcode: slug, programmers: 문제 번호' })
  externalId: string;

  @ApiProperty()
  title: string;

  @ApiProperty({
    type: 'integer',
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
    description: '지금 온도',
  })
  temperature: number;

  @ApiProperty({ type: TemperatureVoteCountsResponse })
  votes: TemperatureVoteCountsResponse;

  @ApiProperty({
    description: '(harder - easier) / total. -1 ~ 1, 투표가 없으면 0',
    minimum: -1,
    maximum: 1,
  })
  skew: number;

  @ApiProperty({
    enum: TEMPERATURE_VERDICTS,
    description: `판정. 투표 ${MIN_VOTES}건 미만이면 insufficient, skew ≥ +${SKEW_THRESHOLD} 면 raise, ≤ -${SKEW_THRESHOLD} 면 lower, 나머지는 ok`,
  })
  verdict: TemperatureVerdict;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
    description:
      '온도 제안 (raise 면 +TEMPERATURE_STEP, lower 면 -TEMPERATURE_STEP, 0~100 안). raise·lower 일 때만 값이 있다',
  })
  suggestedTemperature: number | null;
}
