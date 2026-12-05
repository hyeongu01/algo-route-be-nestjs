import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { Prisma } from '@/lib/prisma/generated/client.js';
import type { Platform } from '@/lib/prisma/generated/enums.js';
import type { ProblemListQuery } from './dto/problem-list.query.js';
import type { CreateAttemptBody } from './dto/create-attempt.body.js';
import { toAttempt, toDetail, toListItem } from './problem.mapper.js';
import type {
  AttemptResponse,
  ProblemDetailResponse,
  ProblemListItemResponse,
} from './type/problem.response.type.js';
import { Paginated } from '@/common/pagination/paginated.js';

const ORDER_BY: Record<
  ProblemListQuery['sort'],
  Prisma.ProblemOrderByWithRelationInput[]
> = {
  'spice-asc': [{ spice: 'asc' }, { title: 'asc' }, { id: 'asc' }],
  'spice-desc': [{ spice: 'desc' }, { title: 'asc' }, { id: 'asc' }],
  title: [{ title: 'asc' }, { id: 'asc' }],
};

const TAGS = {
  include: { tag: true },
  orderBy: { tag: { slug: 'asc' } },
} as const;

@Injectable()
export class ProblemsService {
  constructor(private readonly prisma: PrismaService) {}

  /** userId: 로그인 사용자. 있으면 문제마다 내 풀이 상태를 붙인다 */
  async list(
    query: ProblemListQuery,
    userId: string | null,
  ): Promise<Paginated<ProblemListItemResponse>> {
    const where = this.where(query, userId);

    const [total, problems] = await this.prisma.$transaction([
      this.prisma.problem.count({ where }),
      this.prisma.problem.findMany({
        where,
        orderBy: ORDER_BY[query.sort],
        skip: query.skip,
        take: query.take,
        include: {
          tags: TAGS,
          ...(userId && {
            attempts: {
              where: { userId },
              select: { result: true, createdAt: true },
              orderBy: { createdAt: 'desc' },
            },
          }),
        },
      }),
    ]);

    const items = problems.map((problem) =>
      toListItem(problem, userId ? (problem.attempts ?? []) : null),
    );
    return Paginated.of(items, query, total);
  }

  async detail(
    platform: Platform,
    externalId: string,
    userId: string | null,
  ): Promise<ProblemDetailResponse> {
    const problem = await this.prisma.problem.findUnique({
      where: { platform_externalId: { platform, externalId } },
      include: {
        tags: TAGS,
        ...(userId && {
          attempts: { where: { userId }, orderBy: { createdAt: 'desc' } },
        }),
      },
    });
    if (!problem) throw new NotFoundException('문제를 찾을 수 없습니다');

    return toDetail(problem, userId ? (problem.attempts ?? []) : null);
  }

  /** 내 풀이 기록을 남긴다. 목록·상세의 my 는 기록에서 계산하므로 바로 반영된다 */
  async createAttempt(
    platform: Platform,
    externalId: string,
    userId: string,
    body: CreateAttemptBody,
  ): Promise<AttemptResponse> {
    const problem = await this.prisma.problem.findUnique({
      where: { platform_externalId: { platform, externalId } },
      select: { id: true },
    });
    if (!problem) throw new NotFoundException('문제를 찾을 수 없습니다');

    const attempt = await this.prisma.attempt.create({
      data: {
        userId,
        problemId: problem.id,
        result: body.result,
        language: body.language,
        code: body.code,
        memo: body.memo ?? '',
        seconds: body.seconds ?? null,
        blocker: body.blocker ?? null,
      },
    });
    return toAttempt(attempt);
  }

  private where(
    {
      platform,
      q,
      tags,
      tagsMatch,
      spiceMin,
      spiceMax,
      exclude,
      status,
    }: ProblemListQuery,
    userId: string | null,
  ): Prisma.ProblemWhereInput {
    const and: Prisma.ProblemWhereInput[] = [];
    if (platform) and.push({ platform });
    if (q?.trim()) {
      and.push({ title: { contains: q.trim(), mode: 'insensitive' } });
    }
    if (tags?.length) {
      if (tagsMatch === 'any') {
        // 하나라도 가진 문제
        and.push({ tags: { some: { tag: { slug: { in: tags } } } } });
      } else {
        // 모두 가진 문제
        for (const slug of tags) {
          and.push({ tags: { some: { tag: { slug } } } });
        }
      }
    }
    if (spiceMin !== undefined || spiceMax !== undefined) {
      and.push({ spice: { gte: spiceMin, lte: spiceMax } });
    }
    if (exclude) and.push({ id: { not: exclude } });
    if (status) and.push(this.statusFilter(status, userId));
    return { AND: and };
  }

  private statusFilter(
    status: NonNullable<ProblemListQuery['status']>,
    userId: string | null,
  ): Prisma.ProblemWhereInput {
    // 비로그인 사용자는 기록이 없으므로 모든 문제가 unsolved
    if (!userId) return status === 'unsolved' ? {} : { id: { in: [] } };

    switch (status) {
      case 'solved':
        return { attempts: { some: { userId, result: 'solved' } } };
      case 'failed':
        return {
          attempts: {
            some: { userId },
            none: { userId, result: 'solved' },
          },
        };
      case 'unsolved':
        return { attempts: { none: { userId } } };
    }
  }
}
