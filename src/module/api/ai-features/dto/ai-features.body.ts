import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** 풀이 분석 요청 */
export class AnalyzeSolutionBody {
  @ApiProperty({
    description: '분석할 내 풀이 기록 id (ULID)',
    example: '01JEXAMPLE0000000000000000',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  recordId: string;
}
