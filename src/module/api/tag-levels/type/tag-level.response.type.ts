import { ApiProperty } from '@nestjs/swagger';
import { DateResponse } from '@/common/type/date.response.type.js';
import { TEMPERATURE_MAX, TEMPERATURE_MIN } from '@/lib/problem/temperature.js';
import { TagResponse } from '@/module/api/tags/type/tag.response.type.js';

/** 태그 하나의 내 숙련도 */
export class TagLevelResponse extends TagResponse {
  @ApiProperty({
    description:
      '숙련도. 온도와 같은 눈금(0~100), 소수 첫째 자리까지. 푼 기록이 없는 태그는 온보딩 레벨',
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
    example: 43.5,
  })
  level: number;

  @ApiProperty({
    type: DateResponse,
    nullable: true,
    description: '이 태그로 마지막 통과한 시각. 통과 기록이 없으면 null',
  })
  lastSolvedAt: DateResponse | null;

  static from(
    tag: { slug: string; name: string },
    level: number,
    lastSolvedAt: Date | null,
  ): TagLevelResponse {
    return {
      slug: tag.slug,
      name: tag.name,
      level: Math.round(level * 10) / 10,
      lastSolvedAt: lastSolvedAt ? DateResponse.from(lastSolvedAt) : null,
    };
  }
}

/** 전체 숙련도 (모든 통과 기록, 태그 숙련도와 같은 식) */
export class OverallLevelResponse {
  @ApiProperty({
    description:
      '전체 숙련도. 온도와 같은 눈금(0~100), 소수 첫째 자리까지. 통과 기록이 없으면 온보딩 레벨',
    minimum: TEMPERATURE_MIN,
    maximum: TEMPERATURE_MAX,
    example: 43.5,
  })
  value: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      '온보딩(시작) 온도. 온보딩을 하지 않았으면 null (계산에는 기본값 30 을 쓴다)',
  })
  onboarding: number | null;

  @ApiProperty({
    description:
      '시작 온도 비중 α (0~1, 소수 셋째 자리까지) = 2 / (2 + 센 문제 수). 문제당 최근 통과 하나만 센다. 화면의 "영향력 n%"',
    minimum: 0,
    maximum: 1,
    example: 0.4,
  })
  onboardingWeight: number;

  static from(
    value: number,
    onboarding: number | null,
    onboardingWeight: number,
  ): OverallLevelResponse {
    return {
      value: Math.round(value * 10) / 10,
      onboarding,
      onboardingWeight: Math.round(onboardingWeight * 1000) / 1000,
    };
  }
}
