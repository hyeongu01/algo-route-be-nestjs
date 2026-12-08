import { ApiProperty, OmitType } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import {
  AttemptResult,
  Language,
  Platform,
  TemperatureVoteValue,
} from '@/lib/prisma/generated/enums.js';
import { MY_STATUSES, type MyStatus } from '../dto/problem-list.query.js';
import { TEMPERATURE_MAX, TEMPERATURE_MIN } from '@/lib/problem/temperature.js';
import { TagResponse } from '@/module/api/tags/type/tag.response.type.js';
import { AnalysisResponse } from '@/module/api/ai-features/type/analysis.response.type.js';

/** 로그인 사용자의 이 문제 풀이 상태 */
export class MyProblemStatusResponse {
  @ApiProperty({
    enum: MY_STATUSES,
    description:
      'solved: 통과 기록이 있음, failed: 기록은 있지만 통과 없음, unsolved: 기록 없음',
  })
  status: MyStatus;

  @ApiProperty({ description: '풀이 기록 수' })
  attemptCount: number;

  @ApiProperty({
    type: DateResponse,
    nullable: true,
    description: '마지막 풀이 시각. 기록이 없으면 null',
  })
  lastAttemptedAt: DateResponse | null;

  @ApiProperty({
    enum: TemperatureVoteValue,
    enumName: 'TemperatureVoteValue',
    nullable: true,
    description: '내 체감 온도 투표. 투표하지 않았으면 null',
  })
  myVote: TemperatureVoteValue | null;
}

export class ProblemListItemResponse {
  @ApiProperty({ description: '문제 id (ULID)' })
  id: string;

  @ApiProperty({ enum: Platform, enumName: 'Platform' })
  platform: Platform;

  @ApiProperty({
    description:
      '플랫폼의 문제 식별자. leetcode: slug, programmers: 문제 번호. 상세 조회 경로에 쓴다',
    example: 'move-zeroes',
  })
  externalId: string;

  @ApiProperty({ example: 'Move Zeroes' })
  title: string;

  @ApiProperty({ description: '원문 링크' })
  url: string;

  @ApiProperty({
    description: '온도 0~100 (높을수록 어렵다)',
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
  })
  temperature: number;

  @ApiProperty({ type: [TagResponse] })
  tags: TagResponse[];

  @ApiProperty({
    type: MyProblemStatusResponse,
    nullable: true,
    description: '내 풀이 상태. 로그인하지 않았으면 null',
  })
  my: MyProblemStatusResponse | null;
}

/** 문제 공개 필드 (내 풀이 상태 없음). AI 추천 등 다른 응답에 문제를 담을 때 쓴다 */
export class ProblemSummaryResponse extends OmitType(ProblemListItemResponse, [
  'my',
] as const) {}

export class AttemptResponse {
  @ApiProperty()
  id: string;

  @ApiProperty({
    enum: AttemptResult,
    enumName: 'AttemptResult',
    description: '플랫폼 채점 결과 (사용자가 고른 값)',
  })
  result: AttemptResult;

  @ApiProperty({ enum: Language, enumName: 'Language' })
  language: Language;

  @ApiProperty()
  code: string;

  @ApiProperty()
  memo: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: '풀이에 걸린 시간 (초)',
  })
  seconds: number | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: '실패했을 때 막힌 지점',
  })
  blocker: string | null;

  @ApiProperty({ type: DateResponse })
  createdAt: DateResponse;

  @ApiProperty({
    type: AnalysisResponse,
    nullable: true,
    description: 'AI 분석 결과. 분석하지 않았으면 null',
  })
  aiAnalysis: AnalysisResponse | null;
}

export class MyProblemRecordResponse extends MyProblemStatusResponse {
  @ApiProperty({ type: [AttemptResponse], description: '풀이 기록, 최신순' })
  attempts: AttemptResponse[];
}

export class ProblemDetailResponse extends ProblemListItemResponse {
  @ApiProperty({
    type: String,
    nullable: true,
    description: '문제 요약 (원문 아님)',
  })
  summary: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: '입력 제한',
    example: '1 ≤ n ≤ 10^4',
  })
  constraints: string | null;

  @ApiProperty({
    type: MyProblemRecordResponse,
    nullable: true,
    description: '내 풀이 상태와 기록. 로그인하지 않았으면 null',
  })
  declare my: MyProblemRecordResponse | null;
}

/** 체감 온도 투표 결과 */
export class TemperatureVoteResponse {
  @ApiProperty({ enum: TemperatureVoteValue, enumName: 'TemperatureVoteValue' })
  vote: TemperatureVoteValue;
}
