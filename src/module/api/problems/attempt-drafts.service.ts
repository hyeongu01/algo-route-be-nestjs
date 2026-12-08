import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUniqueViolation } from '@/lib/prisma/prisma-errors.js';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import type { Platform } from '@/lib/prisma/generated/enums.js';
import type {
  FinishAttemptBody,
  UpdateAttemptDraftBody,
} from './dto/attempt-draft.body.js';
import { toAttempt, toCurrentAttempt } from './problem.mapper.js';
import { ProblemsService } from './problems.service.js';
import type {
  AttemptResponse,
  CurrentAttemptResponse,
} from './type/problem.response.type.js';

/**
 * 진행 중인 풀이 (attempt_draft). 사용자 × 문제당 하나.
 * 끝내면 같은 id 로 완료 기록(attempt)을 만들고 진행 중 행은 지운다.
 * 그래서 id 가 완료 기록에 있으면 "이미 끝난 풀이"(409), 어디에도 없으면 404 다.
 */
@Injectable()
export class AttemptDraftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly problems: ProblemsService,
  ) {}

  /** 진행 중 풀이를 시작한다. 이미 있으면 그걸 준다 (created: false) */
  async start(
    platform: Platform,
    externalId: string,
    userId: string,
  ): Promise<{ draft: CurrentAttemptResponse; created: boolean }> {
    const problemId = await this.problems.findProblemId(platform, externalId);
    const existing = await this.prisma.attemptDraft.findUnique({
      where: { userId_problemId: { userId, problemId } },
    });
    if (existing) return { draft: toCurrentAttempt(existing), created: false };

    // 언어는 설정의 기본 언어로 시작한다 (없으면 null)
    const preference = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { defaultLanguage: true },
    });
    try {
      const draft = await this.prisma.attemptDraft.create({
        data: {
          userId,
          problemId,
          language: preference?.defaultLanguage ?? null,
        },
      });
      return { draft: toCurrentAttempt(draft), created: true };
    } catch (error) {
      // 동시에 시작했다: 먼저 만든 쪽을 준다
      if (!isUniqueViolation(error)) throw error;
      const raced = await this.prisma.attemptDraft.findUnique({
        where: { userId_problemId: { userId, problemId } },
      });
      if (!raced) throw error;
      return { draft: toCurrentAttempt(raced), created: false };
    }
  }

  /** 진행 중 풀이 저장. 보낸 필드만 바꾼다 */
  async update(
    id: string,
    userId: string,
    body: UpdateAttemptDraftBody,
  ): Promise<CurrentAttemptResponse> {
    const { count } = await this.prisma.attemptDraft.updateMany({
      where: { id, userId },
      data: {
        language: body.language,
        code: body.code,
        memo: body.memo,
        seconds: body.seconds,
      },
    });
    if (count === 0) throw await this.missing(id, userId);
    const draft = await this.prisma.attemptDraft.findUniqueOrThrow({
      where: { id },
    });
    return toCurrentAttempt(draft);
  }

  /**
   * 진행 중 풀이를 끝낸다: 같은 id 로 완료 기록을 만들고 진행 중 행을 지운다.
   * 통과면 완료 기록 저장과 같이 숙련도를 갱신한다.
   */
  async finish(
    id: string,
    userId: string,
    body: FinishAttemptBody,
  ): Promise<AttemptResponse> {
    const attempt = await this.prisma.$transaction(async (tx) => {
      const draft = await tx.attemptDraft.findFirst({
        where: { id, userId },
        select: { problemId: true },
      });
      // 먼저 지워서 같은 풀이를 동시에 끝내면 한쪽만 통과하게 한다 (행 잠금)
      const { count } = draft
        ? await tx.attemptDraft.deleteMany({ where: { id, userId } })
        : { count: 0 };
      if (!draft || count === 0) return null;
      return this.problems.insertAttempt(tx, userId, draft.problemId, body, id);
    });
    if (!attempt) throw await this.missing(id, userId);
    // 방금 만든 기록이라 분석은 아직 없다
    return toAttempt({ ...attempt, aiAnalysis: null });
  }

  /** 진행 중 풀이를 버린다 ("처음부터") */
  async discard(id: string, userId: string): Promise<void> {
    const { count } = await this.prisma.attemptDraft.deleteMany({
      where: { id, userId },
    });
    if (count === 0) throw await this.missing(id, userId);
  }

  /** 진행 중 풀이가 없을 때: 끝난 내 풀이면 409, 아니면 404 */
  private async missing(
    id: string,
    userId: string,
  ): Promise<ConflictException | NotFoundException> {
    const finished = await this.prisma.attempt.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    return finished
      ? new ConflictException({
          message: '이미 끝난 풀이입니다',
          errorCode: 'attempt_finished',
        })
      : new NotFoundException({
          message: '풀이를 찾을 수 없습니다',
          errorCode: 'attempt_not_found',
        });
  }
}
