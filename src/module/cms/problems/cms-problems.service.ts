import { tagsWhere } from '@/lib/problem/tag-filter.query.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Paginated } from '@/common/pagination/paginated.js';
import type { Prisma } from '@/lib/prisma/generated/client.js';
import type { Platform } from '@/lib/prisma/generated/enums.js';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import {
  isForeignKeyViolation,
  isRecordNotFound,
  isUniqueViolation,
} from '@/lib/prisma/prisma-errors.js';
import { toCmsDetail, toCmsListItem } from './cms-problem.mapper.js';
import type {
  CmsProblemListQuery,
  CmsProblemSort,
} from './dto/cms-problem-list.query.js';
import type {
  CreateProblemBody,
  UpdateProblemBody,
} from './dto/problem.body.js';
import type {
  CmsProblemDetailResponse,
  CmsProblemListItemResponse,
} from './type/cms-problem.response.type.js';

type Tx = Prisma.TransactionClient;

const INCLUDE = {
  tags: { include: { tag: true }, orderBy: { tag: { slug: 'asc' } } },
  _count: { select: { attempts: true } },
} as const;

const ORDER_BY: Record<
  CmsProblemSort,
  Prisma.ProblemOrderByWithRelationInput[]
> = {
  'updated-desc': [{ updatedAt: 'desc' }, { id: 'desc' }],
  'created-desc': [{ createdAt: 'desc' }, { id: 'desc' }],
  'temperature-asc': [{ temperature: 'asc' }, { title: 'asc' }, { id: 'asc' }],
  title: [{ title: 'asc' }, { id: 'asc' }],
};

/** 플랫폼별 식별자 형식과 원문 링크. 링크는 식별자로 만들어 따로 받지 않는다 */
const PLATFORM_RULES: Record<
  Platform,
  { externalId: RegExp; example: string; url: (id: string) => string }
> = {
  leetcode: {
    externalId: /^[a-z0-9]+(-[a-z0-9]+)*$/,
    example: 'move-zeroes',
    url: (id) => `https://leetcode.com/problems/${id}/`,
  },
  programmers: {
    externalId: /^\d+$/,
    example: '42576',
    url: (id) =>
      `https://school.programmers.co.kr/learn/courses/30/lessons/${id}`,
  },
};

const badRequest = (message: string, errorCode: string) =>
  new BadRequestException({ message, errorCode });
const problemNotFound = () => new NotFoundException('문제를 찾을 수 없습니다');

/**
 * 문제 관리. 본문은 저장하지 않는다 (식별자·제목·원문 링크와 우리가 쓴 요약·제한·온도만).
 * 풀이 기록이 있는 문제는 지울 수 없다 (DB 외래 키가 막는다).
 */
@Injectable()
export class CmsProblemsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: CmsProblemListQuery,
  ): Promise<Paginated<CmsProblemListItemResponse>> {
    const where = this.where(query);
    const [total, problems] = await this.prisma.$transaction([
      this.prisma.problem.count({ where }),
      this.prisma.problem.findMany({
        where,
        include: INCLUDE,
        orderBy: ORDER_BY[query.sort],
        skip: query.skip,
        take: query.take,
      }),
    ]);
    return Paginated.of(problems.map(toCmsListItem), query, total);
  }

  async detail(id: string): Promise<CmsProblemDetailResponse> {
    const problem = await this.prisma.problem.findUnique({
      where: { id },
      include: INCLUDE,
    });
    if (!problem) throw problemNotFound();
    return toCmsDetail(problem);
  }

  async create(body: CreateProblemBody): Promise<CmsProblemDetailResponse> {
    const rule = PLATFORM_RULES[body.platform];
    if (!rule.externalId.test(body.externalId)) {
      throw badRequest(
        `${body.platform} 의 externalId 형식이 아닙니다 (예: ${rule.example})`,
        'invalid_external_id',
      );
    }

    try {
      const problem = await this.prisma.$transaction(async (tx) => {
        const tagIds = await resolveTagIds(tx, body.tags ?? []);
        return tx.problem.create({
          data: {
            platform: body.platform,
            externalId: body.externalId,
            url: rule.url(body.externalId),
            title: body.title,
            temperature: body.temperature,
            summary: body.summary ?? null,
            constraints: body.constraints ?? null,
            tags: { create: tagIds.map((tagId) => ({ tagId })) },
          },
          include: INCLUDE,
        });
      });
      return toCmsDetail(problem);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          message: '이미 등록된 문제입니다',
          errorCode: 'problem_exists',
        });
      }
      throw error;
    }
  }

  async update(
    id: string,
    body: UpdateProblemBody,
  ): Promise<CmsProblemDetailResponse> {
    try {
      const problem = await this.prisma.$transaction(async (tx) => {
        const found = await tx.problem.findUnique({
          where: { id },
          select: { id: true },
        });
        if (!found) throw problemNotFound();

        const tagIds =
          body.tags === undefined
            ? undefined
            : await resolveTagIds(tx, body.tags);
        return tx.problem.update({
          where: { id },
          data: {
            title: body.title,
            temperature: body.temperature,
            summary: body.summary,
            constraints: body.constraints,
            ...(tagIds && {
              tags: {
                deleteMany: {},
                create: tagIds.map((tagId) => ({ tagId })),
              },
            }),
          },
          include: INCLUDE,
        });
      });
      return toCmsDetail(problem);
    } catch (error) {
      if (isRecordNotFound(error)) throw problemNotFound();
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.problem.delete({ where: { id } });
    } catch (error) {
      if (isRecordNotFound(error)) throw problemNotFound();
      if (isForeignKeyViolation(error)) {
        throw new ConflictException({
          message: '풀이 기록이 있는 문제는 지울 수 없습니다',
          errorCode: 'problem_has_attempts',
        });
      }
      throw error;
    }
  }

  private where(query: CmsProblemListQuery): Prisma.ProblemWhereInput {
    const and: Prisma.ProblemWhereInput[] = [];
    if (query.platform) and.push({ platform: query.platform });
    if (query.q) {
      and.push({
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { externalId: { contains: query.q, mode: 'insensitive' } },
        ],
      });
    }
    and.push(...tagsWhere(query));
    const empty = (
      field: 'summary' | 'constraints',
    ): Prisma.ProblemWhereInput => ({
      OR: [{ [field]: null }, { [field]: '' }],
    });
    if (query.incomplete === true) {
      and.push({ OR: [empty('summary'), empty('constraints')] });
    } else if (query.incomplete === false) {
      and.push({ NOT: empty('summary') }, { NOT: empty('constraints') });
    }
    return { AND: and };
  }
}

/** 태그 slug → id. 없는 slug 가 있으면 400 */
async function resolveTagIds(tx: Tx, slugs: string[]): Promise<string[]> {
  const unique = [...new Set(slugs.map((s) => s.trim()))];
  if (unique.length === 0) return [];
  const tags = await tx.tag.findMany({
    where: { slug: { in: unique } },
    select: { id: true, slug: true },
  });
  const missing = unique.filter((slug) => !tags.some((t) => t.slug === slug));
  if (missing.length > 0) {
    throw badRequest(`없는 태그: ${missing.join(', ')}`, 'unknown_tags');
  }
  return tags.map((t) => t.id);
}
