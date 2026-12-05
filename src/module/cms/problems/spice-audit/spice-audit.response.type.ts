import { ApiProperty } from '@nestjs/swagger';
import { Platform } from '@/lib/prisma/generated/enums.js';
import {
  MIN_VOTES,
  SKEW_THRESHOLD,
  SPICE_VERDICTS,
  type SpiceVerdict,
} from './spice-judge.js';

export class SpiceVoteCountsResponse {
  @ApiProperty({ type: 'integer', description: '덜 매웠다' })
  easier: number;

  @ApiProperty({ type: 'integer', description: '적당했다' })
  fit: number;

  @ApiProperty({ type: 'integer', description: '더 매웠다' })
  harder: number;

  @ApiProperty({ type: 'integer', description: '전체 투표 수' })
  total: number;
}

export class SpiceAuditItemResponse {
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
    minimum: 1,
    maximum: 5,
    description: '지금 맵기',
  })
  spice: number;

  @ApiProperty({ type: SpiceVoteCountsResponse })
  votes: SpiceVoteCountsResponse;

  @ApiProperty({
    description: '(harder - easier) / total. -1 ~ 1, 투표가 없으면 0',
    minimum: -1,
    maximum: 1,
  })
  skew: number;

  @ApiProperty({
    enum: SPICE_VERDICTS,
    description: `판정. 투표 ${MIN_VOTES}건 미만이면 insufficient, skew ≥ +${SKEW_THRESHOLD} 면 raise, ≤ -${SKEW_THRESHOLD} 면 lower, 나머지는 ok`,
  })
  verdict: SpiceVerdict;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: 5,
    description: '한 단계 조정한 맵기 제안. raise·lower 일 때만 값이 있다',
  })
  suggestedSpice: number | null;
}
