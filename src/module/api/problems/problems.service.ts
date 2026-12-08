import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { Attempt, Prisma } from '@/lib/prisma/generated/client.js';
import type {
  Platform,
  TemperatureVoteValue,
} from '@/lib/prisma/generated/enums.js';
import type { ProblemListQuery } from './dto/problem-list.query.js';
import type { CreateAttemptBody } from './dto/create-attempt.body.js';

/** 완료 기록 내용 (바로 남길 때·진행 중 풀이를 끝낼 때 공통) */
export type AttemptInput = Pick<
  CreateAttemptBody,
  'result' | 'language' | 'code' | 'memo' | 'seconds' | 'blocker'
>;
import {
  toAttempt,
  toDetail,
  toListItem,
  type AttemptWithAnalysis,
} from './problem.mapper.js';
import type {
  AttemptResponse,
  ProblemDetailResponse,
  TemperatureVoteResponse,
  ProblemListItemResponse,
} from './type/problem.response.type.js';
import { Paginated } from '@/common/pagination/paginated.js';
import { tagsWhere } from '@/lib/problem/tag-filter.query.js';
import { TagLevelsService } from '@/module/api/tag-levels/tag-levels.service.js';

const ORDER_BY: Record<
  ProblemListQuery['sort'],
  Prisma.ProblemOrderByWithRelationInput[]
> = {
  'temperature-asc': [{ temperature: 'asc' }, { title: 'asc' }, { id: 'asc' }],
  'temperature-desc': [
    { temperature: 'desc' },
    { title: 'asc' },
    { id: 'asc' },
  ],
  title: [{ title: 'asc' }, { id: 'asc' }],
};

const TAGS = {
  include: { tag: true },
  orderBy: { tag: { slug: 'asc' } },
} as const;

@Injectable()
export class ProblemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tagLevels: TagLevelsService,
  ) {}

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
            temperatureVotes: { where: { userId }, select: { vote: true } },
            attemptDrafts: { where: { userId }, select: { id: true } },
          }),
        },
      }),
    ]);

    const items = problems.map((problem) =>
      toListItem(
        problem,
        userId ? (problem.attempts ?? []) : null,
        problem.temperatureVotes?.[0]?.vote ?? null,
        (problem.attemptDrafts?.length ?? 0) > 0,
      ),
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
        ...(userId
          ? {
              attempts: {
                where: { userId },
                orderBy: { createdAt: 'desc' },
                include: { aiAnalysis: true },
              },
              temperatureVotes: { where: { userId }, select: { vote: true } },
              attemptDrafts: { where: { userId } },
            }
          : {}),
      },
    });
    if (!problem) throw new NotFoundException('문제를 찾을 수 없습니다');

    // 조건부 include 라 Prisma 가 attempts 의 aiAnalysis 를 추론하지 못한다 (위 include 에 있다)
    const attempts = problem.attempts as AttemptWithAnalysis[] | undefined;
    return toDetail(
      problem,
      userId ? (attempts ?? []) : null,
      problem.temperatureVotes?.[0]?.vote ?? null,
      problem.attemptDrafts?.[0] ?? null,
    );
  }

  /**
   * 완료한 풀이 기록을 바로 남긴다 (진행 중 풀이 없이).
   * 목록·상세의 my 는 기록에서 계산하므로 바로 반영된다.
   */
  async createAttempt(
    platform: Platform,
    externalId: string,
    userId: string,
    body: CreateAttemptBody,
  ): Promise<AttemptResponse> {
    const problemId = await this.findProblemId(platform, externalId);
    const attempt = await this.prisma.$transaction((tx) =>
      this.insertAttempt(tx, userId, problemId, body),
    );
    // 방금 만든 기록이라 분석은 아직 없다
    return toAttempt({ ...attempt, aiAnalysis: null });
  }

  /**
   * 완료 기록을 만든다 (트랜잭션 안에서). 바로 남길 때와 진행 중 풀이를 끝낼 때 같이 쓴다.
   * 지금 문제의 온도·태그를 기록에 스냅샷으로 남긴다 (나중에 CMS 가 바꿔도 기록은 그대로).
   * 통과 기록이면 태그별 숙련도를 갱신한다 (실패는 넣지 않는다).
   * id: 진행 중 풀이를 끝낼 때 그 id 를 그대로 쓴다 (없으면 새로 만든다)
   */
  async insertAttempt(
    tx: Prisma.TransactionClient,
    userId: string,
    problemId: string,
    input: AttemptInput,
    id?: string,
  ): Promise<Attempt> {
    const problem = await tx.problem.findUnique({
      where: { id: problemId },
      select: {
        temperature: true,
        tags: { select: { tagId: true }, orderBy: { tagId: 'asc' } },
      },
    });
    if (!problem) throw new NotFoundException('문제를 찾을 수 없습니다');

    const data = {
      ...(id && { id }),
      userId,
      problemId,
      temperature: problem.temperature,
      tagIds: problem.tags.map((t) => t.tagId),
      result: input.result,
      language: input.language,
      code: input.code,
      memo: input.memo ?? '',
      seconds: input.seconds ?? null,
      blocker: input.blocker ?? null,
    };
    if (data.result !== 'solved') return tx.attempt.create({ data });

    await this.tagLevels.lock(tx, userId);
    // 같은 문제의 이전 최근 통과: 그 기여분을 빼고 새 기록을 더한다
    const previous = await tx.attempt.findFirst({
      where: { userId, problemId, result: 'solved' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { temperature: true, tagIds: true, createdAt: true },
    });
    const created = await tx.attempt.create({ data });
    await this.tagLevels.onSolved(tx, userId, created, previous);
    return created;
  }

  /**
   * 체감 온도 투표. 풀이 기록(통과·실패 모두)이 있어야 한다. 다시 보내면 덮어쓴다.
   * 기록이 없으면 403 (error.code: no_attempts)
   */
  async voteTemperature(
    platform: Platform,
    externalId: string,
    userId: string,
    vote: TemperatureVoteValue,
  ): Promise<TemperatureVoteResponse> {
    const problemId = await this.findProblemId(platform, externalId);

    const attempted = await this.prisma.attempt.findFirst({
      where: { userId, problemId },
      select: { id: true },
    });
    if (!attempted) {
      throw new ForbiddenException({
        message: '풀이 기록이 있는 문제에만 투표할 수 있습니다',
        errorCode: 'no_attempts',
      });
    }

    const saved = await this.prisma.temperatureVote.upsert({
      where: { userId_problemId: { userId, problemId } },
      create: { userId, problemId, vote },
      update: { vote },
      select: { vote: true },
    });
    return { vote: saved.vote };
  }

  async findProblemId(platform: Platform, externalId: string): Promise<string> {
    const problem = await this.prisma.problem.findUnique({
      where: { platform_externalId: { platform, externalId } },
      select: { id: true },
    });
    if (!problem) throw new NotFoundException('문제를 찾을 수 없습니다');
    return problem.id;
  }

  private where(
    {
      platform,
      q,
      tags,
      tagsMatch,
      temperatureMin,
      temperatureMax,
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
    and.push(...tagsWhere({ tags, tagsMatch }));
    if (temperatureMin !== undefined || temperatureMax !== undefined) {
      and.push({ temperature: { gte: temperatureMin, lte: temperatureMax } });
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
      case 'in_progress':
        return {
          attempts: { none: { userId, result: 'solved' } },
          attemptDrafts: { some: { userId } },
        };
      case 'failed':
        return {
          attempts: {
            some: { userId },
            none: { userId, result: 'solved' },
          },
          attemptDrafts: { none: { userId } },
        };
      case 'unsolved':
        return {
          attempts: { none: { userId } },
          attemptDrafts: { none: { userId } },
        };
    }
  }
}
