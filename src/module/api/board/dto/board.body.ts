import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

/** 문자열이면 앞뒤 공백을 지운다 */
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const TITLE = {
  minLength: 1,
  maxLength: 100,
  description: '앞뒤 공백은 지운다',
};
const BODY = {
  maxLength: 10000,
  description: '공백만은 불가. 들여쓰기 때문에 trim 하지 않는다',
};
const SPOILER = { default: false, description: '풀이 내용 포함 여부' };

/** 질문 작성 */
export class CreateBoardQuestionBody {
  @ApiProperty(TITLE)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title: string;

  @ApiProperty(BODY)
  @IsString()
  @Matches(/\S/, { message: '내용을 입력하세요' })
  @MaxLength(10000)
  body: string;

  @ApiPropertyOptional(SPOILER)
  @IsOptional()
  @IsBoolean()
  spoiler?: boolean;
}

/** 질문 수정. 보낸 필드만 바꾼다 */
export class UpdateBoardQuestionBody {
  @ApiPropertyOptional(TITLE)
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title?: string;

  @ApiPropertyOptional(BODY)
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: '내용을 입력하세요' })
  @MaxLength(10000)
  body?: string;

  @ApiPropertyOptional(SPOILER)
  @IsOptional()
  @IsBoolean()
  spoiler?: boolean;
}

/** 답변 작성 */
export class CreateBoardAnswerBody {
  @ApiProperty(BODY)
  @IsString()
  @Matches(/\S/, { message: '내용을 입력하세요' })
  @MaxLength(10000)
  body: string;

  @ApiPropertyOptional(SPOILER)
  @IsOptional()
  @IsBoolean()
  spoiler?: boolean;
}

/** 답변 수정. 보낸 필드만 바꾼다 */
export class UpdateBoardAnswerBody {
  @ApiPropertyOptional(BODY)
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: '내용을 입력하세요' })
  @MaxLength(10000)
  body?: string;

  @ApiPropertyOptional(SPOILER)
  @IsOptional()
  @IsBoolean()
  spoiler?: boolean;
}

/** 채택 */
export class AcceptBoardAnswerBody {
  @ApiProperty({
    type: String,
    nullable: true,
    description: '채택할 답변 id. null 이면 채택 취소',
  })
  @ValidateIf((o: AcceptBoardAnswerBody) => o.answerId !== null)
  @IsString()
  @Length(26, 26)
  answerId: string | null;
}
