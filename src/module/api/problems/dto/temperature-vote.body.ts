import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { TemperatureVoteValue } from '@/lib/prisma/generated/enums.js';

/** 체감 온도 투표 */
export class TemperatureVoteBody {
  @ApiProperty({
    enum: TemperatureVoteValue,
    enumName: 'TemperatureVoteValue',
    description: 'easier: 덜 뜨거웠다, fit: 적당했다, harder: 더 뜨거웠다',
  })
  @IsEnum(TemperatureVoteValue)
  vote: TemperatureVoteValue;
}
