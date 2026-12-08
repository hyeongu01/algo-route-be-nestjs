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
      '우선순위 solved > in_progress > failed > unsolved. solved: 통과 기록이 있음(다시 풀고 있어도), in_progress: 통과 없이 진행 중인 풀이가 있음, failed: 실패 기록만 있음, unsolved: 기록·진행 중 풀이 없음',
  })
  status: MyStatus;

  @ApiProperty({ description: '완료한 풀이 기록 수 (진행 중 풀이는 세지 않는다)' })
  attemptCount: number;

  @ApiProperty({
    type: DateResponse,
    nullable: true,
    description: '마지막 완료 기록 시각. 완료 기록이 없으면 null',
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

/** 진행 중인 풀이. 문제당 하나, 끝내면 완료 기록(AttemptResponse)이 되고 사라진다 */
export class CurrentAttemptResponse {
  @ApiProperty({
    description:
      '진행 중 풀이 id. PATCH·DELETE /attempts/{id}, POST /attempts/{id}/finish 에 쓴다. 끝내면 완료 기록은 새 id 를 받는다',
  })
  id: string;

  @ApiProperty({
    enum: Language,
    enumName: 'Language',
    nullable: true,
    description: '아직 고르지 않았으면 null',
  })
  language: Language | null;

  @ApiProperty()
  code: string;

  @ApiProperty()
  memo: string;

  @ApiProperty({ type: 'integer', description: '지금까지 걸린 시간 (초)' })
  seconds: number;

  @ApiProperty({ type: DateResponse, description: '시작한 시각' })
  createdAt: DateResponse;

  @ApiProperty({ type: DateResponse, description: '마지막으로 저장한 시각' })
  updatedAt: DateResponse;
}

export class MyProblemRecordResponse extends MyProblemStatusResponse {
  @ApiProperty({
    type: [AttemptResponse],
    description: '완료한 풀이 기록, 최신순 (진행 중 풀이는 currentAttempt)',
  })
  attempts: AttemptResponse[];

  @ApiProperty({
    type: CurrentAttemptResponse,
    nullable: true,
    description: '진행 중인 풀이. 없으면 null',
  })
  currentAttempt: CurrentAttemptResponse | null;
}

/**
 * 문제 상세. 문제의 summary·constraints 는 AI 풀이 평가 문맥이라 사용자 응답에 넣지 않는다
 */
export class ProblemDetailResponse extends ProblemListItemResponse {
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
