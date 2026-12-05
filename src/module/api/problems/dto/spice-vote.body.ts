import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { SpiceVoteValue } from '@/lib/prisma/generated/enums.js';

/** 체감 맵기 투표 */
export class SpiceVoteBody {
  @ApiProperty({
    enum: SpiceVoteValue,
    enumName: 'SpiceVoteValue',
    description: 'easier: 덜 매웠다, fit: 적당했다, harder: 더 매웠다',
  })
  @IsEnum(SpiceVoteValue)
  vote: SpiceVoteValue;
}
