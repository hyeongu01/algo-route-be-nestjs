import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PageQuery } from '@/common/pagination/page.query.js';

export const RANKING_PERIODS = ['all', 'weekly'] as const;
export type RankingPeriod = (typeof RANKING_PERIODS)[number];

const PERIOD_DESCRIPTION =
  'all: 전체 점수, weekly: 최근 7일(KST, 오늘 포함) 점수';

/** GET /rankings/me */
export class RankingPeriodQuery {
  @ApiPropertyOptional({
    enum: RANKING_PERIODS,
    enumName: 'RankingPeriod',
    default: 'all',
    description: PERIOD_DESCRIPTION,
  })
  @IsOptional()
  @IsIn(RANKING_PERIODS)
  period: RankingPeriod = 'all';
}

/** GET /rankings — page, size + period */
export class RankingListQuery extends PageQuery {
  @ApiPropertyOptional({
    enum: RANKING_PERIODS,
    enumName: 'RankingPeriod',
    default: 'all',
    description: PERIOD_DESCRIPTION,
  })
  @IsOptional()
  @IsIn(RANKING_PERIODS)
  period: RankingPeriod = 'all';
}
