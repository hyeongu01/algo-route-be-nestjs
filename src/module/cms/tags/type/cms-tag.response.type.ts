import { ApiProperty } from '@nestjs/swagger';
import type { Tag } from '@/lib/prisma/generated/client.js';

export class CmsTagResponse {
  @ApiProperty({ description: '태그 id (ULID)' })
  id: string;

  @ApiProperty({ example: 'sliding-window' })
  slug: string;

  @ApiProperty({ example: '슬라이딩 윈도우' })
  name: string;

  @ApiProperty({ description: '이 태그가 붙은 문제 수' })
  problemCount: number;

  static from(tag: Tag & { _count: { problems: number } }): CmsTagResponse {
    return {
      id: tag.id,
      slug: tag.slug,
      name: tag.name,
      problemCount: tag._count.problems,
    };
  }
}
