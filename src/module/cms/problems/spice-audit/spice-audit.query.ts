import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PageQuery } from '@/common/pagination/page.query.js';
import { SPICE_VERDICTS, type SpiceVerdict } from './spice-judge.js';

/** 체감 맵기 감사 목록 쿼리. page, size 는 PageQuery */
export class SpiceAuditQuery extends PageQuery {
  @ApiPropertyOptional({
    enum: SPICE_VERDICTS,
    description:
      '이 판정의 문제만. raise: 올릴 것, lower: 내릴 것, ok: 적당함, insufficient: 투표 부족',
  })
  @IsOptional()
  @IsIn(SPICE_VERDICTS)
  verdict?: SpiceVerdict;
}
