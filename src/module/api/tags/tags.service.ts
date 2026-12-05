import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { TagWithCountResponse } from './type/tag.response.type.js';

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  /** 전체 태그, 이름순. 태그 수가 적어 페이지로 나누지 않는다 */
  async list(): Promise<TagWithCountResponse[]> {
    const tags = await this.prisma.tag.findMany({
      orderBy: [{ name: 'asc' }, { slug: 'asc' }],
      select: {
        slug: true,
        name: true,
        _count: { select: { problems: true } },
      },
    });
    return tags.map(({ slug, name, _count }) => ({
      slug,
      name,
      problemCount: _count.problems,
    }));
  }
}
