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
