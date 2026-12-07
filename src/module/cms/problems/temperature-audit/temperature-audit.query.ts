import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PageQuery } from '@/common/pagination/page.query.js';
import {
  TEMPERATURE_VERDICTS,
  type TemperatureVerdict,
} from './temperature-judge.js';

/** 체감 온도 감사 목록 쿼리. page, size 는 PageQuery */
export class TemperatureAuditQuery extends PageQuery {
  @ApiPropertyOptional({
    enum: TEMPERATURE_VERDICTS,
    description:
      '이 판정의 문제만. raise: 올릴 것, lower: 내릴 것, ok: 적당함, insufficient: 투표 부족',
  })
  @IsOptional()
  @IsIn(TEMPERATURE_VERDICTS)
  verdict?: TemperatureVerdict;
}
