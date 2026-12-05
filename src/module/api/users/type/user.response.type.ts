import { ApiProperty } from '@nestjs/swagger';
import type { User } from '@/lib/prisma/generated/client.js';
import { DateResponse } from '@/common/type/date.response.type.js';

/** 사용자 정보 응답 (공개해도 되는 필드만) */
export class UserResponse {
  @ApiProperty({
    description: '사용자 id (ULID)',
    example: '01JEXAMPLE0000000000000000',
  })
  id: string;

  @ApiProperty({ description: '표시 이름', example: 'kim' })
  name: string;

  @ApiProperty({
    description: '가입할 때 쓴 이메일 (소문자)',
    example: 'abc1234@example.com',
  })
  email: string;

  @ApiProperty({
    description: '프로필 사진 URL. 없으면 null',
    type: String,
    nullable: true,
    example: 'https://lh3.googleusercontent.com/a/example',
  })
  picture: string | null;

  @ApiProperty({ description: '가입한 시각', type: DateResponse })
  createdAt: DateResponse;

  static fromUser(user: User): UserResponse {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      picture: user.picture,
      createdAt: DateResponse.from(user.createdAt),
    };
  }
}
