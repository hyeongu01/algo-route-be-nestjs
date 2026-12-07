import { ApiProperty } from '@nestjs/swagger';
import { Platform } from '@/lib/prisma/generated/enums.js';
import type { RankingEntry } from '../ranking.calc.js';

/** 랭킹에 공개되는 사용자 정보 (이메일 제외) */
export class RankingUserResponse {
  @ApiProperty({
    description: '사용자 id (ULID)',
    example: '01JEXAMPLE0000000000000000',
  })
  id: string;

  @ApiProperty({ description: '표시 이름', example: '알고리즘러' })
  name: string;

  @ApiProperty({
    description: '프로필 사진 URL. 없으면 null',
    type: String,
    nullable: true,
  })
  picture: string | null;
}

/** 랭킹 한 줄 */
export class RankingItemResponse {
  @ApiProperty({
    description: '순위 (1부터). 동점이면 같은 값 (1, 2, 2, 4)',
    example: 1,
  })
  rank: number;

  @ApiProperty({ type: RankingUserResponse })
  user: RankingUserResponse;

  @ApiProperty({ description: '전체 푼 문제 수', example: 12 })
  solved: number;

  @ApiProperty({ description: '전체 점수', example: 40 })
  score: number;

  @ApiProperty({ description: '최근 7일 푼 문제 수', example: 3 })
  weeklySolved: number;

  @ApiProperty({
    description: '최근 7일 점수 (period=weekly 의 정렬 기준)',
    example: 9,
  })
  weeklyScore: number;

  @ApiProperty({ description: '연속 일수 (오늘 또는 어제까지)', example: 4 })
  streak: number;

  @ApiProperty({
    enum: Platform,
    enumName: 'Platform',
    isArray: true,
    description: '푼 문제가 있는 플랫폼',
  })
  platforms: Platform[];

  static from(
    entry: RankingEntry,
    user: RankingUserResponse,
  ): RankingItemResponse {
    const res = new RankingItemResponse();
    res.rank = entry.rank;
    res.user = user;
    res.solved = entry.solved;
    res.score = entry.score;
    res.weeklySolved = entry.weeklySolved;
    res.weeklyScore = entry.weeklyScore;
    res.streak = entry.streak;
    res.platforms = entry.platforms;
    return res;
  }
}

/** GET /rankings/me */
export class MyRankingResponse {
  @ApiProperty({
    type: RankingItemResponse,
    nullable: true,
    description: '그 기간에 푼 문제가 없으면 null (순위 없음)',
  })
  item: RankingItemResponse | null;

  @ApiProperty({
    description: '그 기간 랭킹에 오른 전체 사용자 수 ("n명 중 k위")',
    example: 42,
  })
  rankedUsers: number;
}
