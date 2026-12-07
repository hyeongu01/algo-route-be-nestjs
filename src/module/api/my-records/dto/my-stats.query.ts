import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class MyStatsQuery {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 53,
    default: 26,
    description: 'daily 에 담을 기간 (주)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(53)
  heatmapWeeks: number = 26;
}
