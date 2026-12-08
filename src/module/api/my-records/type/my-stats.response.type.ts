import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import { TEMPERATURE_MAX, TEMPERATURE_MIN } from '@/lib/problem/temperature.js';
import { TagResponse } from '@/module/api/tags/type/tag.response.type.js';
import { OverallLevelResponse } from '@/module/api/tag-levels/type/tag-level.response.type.js';

const INT = { type: 'integer' } as const;

@ApiSchema({ description: '온도 구간(20° 단위)별 푼 문제 수' })
export class TemperatureBandCountsResponse {
  @ApiProperty({ ...INT, description: '0~19°' })
  '1': number;

  @ApiProperty({ ...INT, description: '20~39°' })
  '2': number;

  @ApiProperty({ ...INT, description: '40~59°' })
  '3': number;

  @ApiProperty({ ...INT, description: '60~79°' })
  '4': number;

  @ApiProperty({ ...INT, description: '80~100°' })
  '5': number;
}

@ApiSchema({ description: '플랫폼별 푼 문제 수' })
export class PlatformCountsResponse {
  @ApiProperty(INT)
  leetcode: number;

  @ApiProperty(INT)
  programmers: number;
}

export class MyTemperatureResponse {
  @ApiProperty({
    description: '푼 문제 온도 평균 (0~100, 소수)',
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
  })
  avg: number;

  @ApiProperty({
    description: '처음 푼 지 가장 최근인 문제들의 온도 평균 (0~100, 소수)',
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
  })
  recent: number;

  @ApiProperty({ ...INT, description: 'recent 에 쓴 문제 수 (최대 10)' })
  recentN: number;
}

export class TopicStatResponse {
  @ApiProperty({ type: TagResponse })
  tag: TagResponse;

  @ApiProperty({ ...INT, description: '내가 푼 이 태그 문제 수' })
  solved: number;

  @ApiProperty({
    ...INT,
    description: '아직 못 푼 이 태그 문제 수 (시도 안 한 문제 포함)',
  })
  unsolved: number;

  @ApiProperty({
    type: DateResponse,
    nullable: true,
    description: '이 태그 문제를 마지막으로 통과한 시각. 없으면 null',
  })
  lastSolvedAt: DateResponse | null;
}

export class MonthlyCountResponse {
  @ApiProperty({ description: 'YYYY-MM (KST)', example: '2026-12' })
  month: string;

  @ApiProperty(INT)
  count: number;
}

export class DailyCountResponse {
  @ApiProperty({ description: 'YYYY-MM-DD (KST)', example: '2026-12-07' })
  date: string;

  @ApiProperty(INT)
  count: number;
}

export class MyStatsResponse {
  @ApiProperty({
    description: '집계 기준 오늘 (KST, YYYY-MM-DD)',
    example: '2026-12-07',
  })
  today: string;

  @ApiProperty({
    ...INT,
    description: '푼 문제 수 (통과 시도가 있는 문제, 문제 기준)',
  })
  solved: number;

  @ApiProperty({
    ...INT,
    description: '시도한 문제 수 (완료 기록이 있는 문제, 통과·실패 모두)',
  })
  attempted: number;

  @ApiProperty({
    ...INT,
    description: '시도중인 문제 수 (통과 없이 진행 중인 풀이가 있는 문제)',
  })
  inProgress: number;

  @ApiProperty({ ...INT, description: '서비스 전체 문제 수' })
  totalProblems: number;

  @ApiProperty({
    type: OverallLevelResponse,
    description:
      '전체 숙련도. 태그별 숙련도(/users/me/tag-levels)와 같은 식을 모든 통과 기록에 쓴 값',
  })
  level: OverallLevelResponse;

  @ApiProperty({ type: TemperatureBandCountsResponse })
  byBand: TemperatureBandCountsResponse;

  @ApiProperty({ type: PlatformCountsResponse })
  byPlatform: PlatformCountsResponse;

  @ApiProperty({
    ...INT,
    description:
      '점수. 푼 문제마다 지금 온도 구간 점수(0~19°:1, 20~39°:2, 40~59°:3, 60~79°:5, 80°+:6)의 합',
  })
  score: number;

  @ApiProperty({
    ...INT,
    description: '오늘(없으면 어제)까지 연속으로 푼 날 수 (KST, 첫 통과 기준)',
  })
  streak: number;

  @ApiProperty({ ...INT, description: '푼 날 수 (첫 통과 날짜 기준)' })
  activeDays: number;

  @ApiProperty({
    ...INT,
    description: '최근 7일(오늘 포함) 동안 처음 푼 문제 수',
  })
  weeklySolved: number;

  @ApiProperty({
    type: MyTemperatureResponse,
    nullable: true,
    description: '푼 문제 온도 평균. 푼 문제가 없으면 null',
  })
  temperature: MyTemperatureResponse | null;

  @ApiProperty({ type: [TopicStatResponse], description: '모든 태그, 이름순' })
  topics: TopicStatResponse[];

  @ApiProperty({
    type: [MonthlyCountResponse],
    description:
      '최근 6개월(이번 달 포함, KST) 첫 통과 문제 수. 항상 6개, 오래된 달부터. 푼 문제가 없는 달은 0',
  })
  monthly: MonthlyCountResponse[];

  @ApiProperty({
    type: [DailyCountResponse],
    description:
      '최근 heatmapWeeks 주의 날짜별 처음 푼 문제 수, 날짜순. 0인 날은 없음',
  })
  daily: DailyCountResponse[];
}
