import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import {
  isRecordNotFound,
  isUniqueViolation,
} from '@/lib/prisma/prisma-errors.js';
import type { CreateTagBody, UpdateTagBody } from './dto/tag.body.js';
import { CmsTagResponse } from './type/cms-tag.response.type.js';

const WITH_COUNT = { _count: { select: { problems: true } } } as const;

const slugTaken = () =>
  new ConflictException({
    message: '이미 있는 slug 입니다',
    errorCode: 'slug_taken',
  });
const tagNotFound = () => new NotFoundException('태그를 찾을 수 없습니다');

/** 태그 관리. 태그는 수가 적어 페이지로 나누지 않는다 */
@Injectable()
export class CmsTagsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<CmsTagResponse[]> {
    const tags = await this.prisma.tag.findMany({
      include: WITH_COUNT,
      orderBy: [{ name: 'asc' }, { slug: 'asc' }],
    });
    return tags.map((tag) => CmsTagResponse.from(tag));
  }

  async create(body: CreateTagBody): Promise<CmsTagResponse> {
    try {
      return CmsTagResponse.from(
        await this.prisma.tag.create({ data: body, include: WITH_COUNT }),
      );
    } catch (error) {
      if (isUniqueViolation(error)) throw slugTaken();
      throw error;
    }
  }

  async update(id: string, body: UpdateTagBody): Promise<CmsTagResponse> {
    try {
      return CmsTagResponse.from(
        await this.prisma.tag.update({
          where: { id },
          data: { slug: body.slug, name: body.name },
          include: WITH_COUNT,
        }),
      );
    } catch (error) {
      if (isUniqueViolation(error)) throw slugTaken();
      if (isRecordNotFound(error)) throw tagNotFound();
      throw error;
    }
  }

  /**
   * 지우면 붙어 있던 문제에서도 빠진다 (문제는 남는다).
   * 사용자 숙련도의 이 태그 행도 지운다 (user_tag_level 은 전체 숙련도 행 때문에 tag 외래 키가 없다)
   */
  async remove(id: string): Promise<void> {
    try {
      await this.prisma.$transaction([
        this.prisma.userTagLevel.deleteMany({ where: { tagId: id } }),
        this.prisma.tag.delete({ where: { id } }),
      ]);
    } catch (error) {
      if (isRecordNotFound(error)) throw tagNotFound();
      throw error;
    }
  }
}
