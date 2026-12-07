import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Paginated } from '@/common/pagination/paginated.js';
import type { PageQuery } from '@/common/pagination/page.query.js';
import type { Prisma } from '@/lib/prisma/generated/client.js';
import type { Platform } from '@/lib/prisma/generated/enums.js';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import {
  ANSWER_INCLUDE,
  QUESTION_DETAIL_INCLUDE,
  QUESTION_INCLUDE,
} from './board.include.js';
import type {
  CreateBoardAnswerBody,
  CreateBoardQuestionBody,
  UpdateBoardAnswerBody,
  UpdateBoardQuestionBody,
} from './dto/board.body.js';
import {
  BoardAnswerResponse,
  BoardQuestionDetailResponse,
  BoardQuestionResponse,
} from './type/board.response.type.js';

const NEWEST_FIRST = [{ createdAt: 'desc' }, { id: 'desc' }] as const;

/**
 * 문제 Q&A 게시판. 삭제는 항상 soft delete (deletedAt).
 * 글 검사 순서: 없음 404 -> 삭제됨 409 post_deleted -> 남의 글 403 not_author
 */
@Injectable()
export class BoardService {
  constructor(private readonly prisma: PrismaService) {}

  /** 문제별 질문 목록. 삭제된 질문은 살아 있는 답변이 있을 때만 자리표시로 남는다 */
  async listByProblem(
    platform: Platform,
    externalId: string,
    query: PageQuery,
    userId: string | null,
  ): Promise<Paginated<BoardQuestionResponse>> {
    const problemId = await this.findProblemId(platform, externalId);
    return this.list(
      {
        problemId,
        OR: [{ deletedAt: null }, { answers: { some: { deletedAt: null } } }],
      },
      query,
      userId,
    );
  }

  /** 전체 문제의 최근 질문 (삭제된 질문 제외) */
  listRecent(
    query: PageQuery,
    userId: string | null,
  ): Promise<Paginated<BoardQuestionResponse>> {
    return this.list({ deletedAt: null }, query, userId);
  }

  /** 질문 상세. 삭제된 질문도 자리표시로 200 */
  async getQuestion(
    id: string,
    userId: string | null,
  ): Promise<BoardQuestionDetailResponse> {
    const row = await this.prisma.boardQuestion.findUnique({
      where: { id },
      include: QUESTION_DETAIL_INCLUDE,
    });
    if (!row) throw this.questionNotFound();
    return BoardQuestionDetailResponse.fromDetail(row, userId);
  }

  async createQuestion(
    platform: Platform,
    externalId: string,
    userId: string,
    body: CreateBoardQuestionBody,
  ): Promise<BoardQuestionResponse> {
    const problemId = await this.findProblemId(platform, externalId);
    await this.requireAttempt(userId, problemId);
    const row = await this.prisma.boardQuestion.create({
      data: {
        problemId,
        authorId: userId,
        title: body.title,
        body: body.body,
        spoiler: body.spoiler ?? false,
      },
      include: QUESTION_INCLUDE,
    });
    return BoardQuestionResponse.from(row, userId);
  }

  async updateQuestion(
    id: string,
    userId: string,
    body: UpdateBoardQuestionBody,
  ): Promise<BoardQuestionResponse> {
    await this.findOwnQuestion(id, userId);
    const row = await this.prisma.boardQuestion.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.body !== undefined && { body: body.body }),
        ...(body.spoiler !== undefined && { spoiler: body.spoiler }),
        editedAt: new Date(),
      },
      include: QUESTION_INCLUDE,
    });
    return BoardQuestionResponse.from(row, userId);
  }

  /** 항상 soft delete. 답변 유무·채택 여부와 상관없다 */
  async deleteQuestion(id: string, userId: string): Promise<void> {
    await this.findOwnQuestion(id, userId);
    const { count } = await this.prisma.boardQuestion.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (count === 0) throw this.postDeleted();
  }

  async createAnswer(
    questionId: string,
    userId: string,
    body: CreateBoardAnswerBody,
  ): Promise<BoardAnswerResponse> {
    const question = await this.prisma.boardQuestion.findUnique({
      where: { id: questionId },
      select: { problemId: true, deletedAt: true },
    });
    if (!question) throw this.questionNotFound();
    if (question.deletedAt) throw this.postDeleted();
    await this.requireAttempt(userId, question.problemId);

    const row = await this.prisma.boardAnswer.create({
      data: {
        questionId,
        authorId: userId,
        body: body.body,
        spoiler: body.spoiler ?? false,
      },
      include: ANSWER_INCLUDE,
    });
    // 새 답변은 채택 전
    return BoardAnswerResponse.from(row, null, userId);
  }

  async updateAnswer(
    id: string,
    userId: string,
    body: UpdateBoardAnswerBody,
  ): Promise<BoardAnswerResponse> {
    await this.findOwnAnswer(id, userId);
    const row = await this.prisma.boardAnswer.update({
      where: { id },
      data: {
        ...(body.body !== undefined && { body: body.body }),
        ...(body.spoiler !== undefined && { spoiler: body.spoiler }),
        editedAt: new Date(),
      },
      include: { ...ANSWER_INCLUDE, acceptedIn: { select: { id: true } } },
    });
    return BoardAnswerResponse.from(
      row,
      row.acceptedIn ? row.id : null,
      userId,
    );
  }

  /** 항상 soft delete. 채택돼 있어도 질문의 acceptedAnswerId 는 그대로 둔다 */
  async deleteAnswer(id: string, userId: string): Promise<void> {
    await this.findOwnAnswer(id, userId);
    const { count } = await this.prisma.boardAnswer.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (count === 0) throw this.postDeleted();
  }

  /** 채택 (질문 작성자만). answerId 가 null 이면 취소. 질문의 editedAt 은 바꾸지 않는다 */
  async acceptAnswer(
    questionId: string,
    userId: string,
    answerId: string | null,
  ): Promise<BoardQuestionResponse> {
    await this.findOwnQuestion(questionId, userId);
    if (answerId !== null) {
      const answer = await this.prisma.boardAnswer.findFirst({
        where: { id: answerId, questionId },
        select: { id: true, deletedAt: true },
      });
      if (!answer) {
        throw new BadRequestException({
          message: '이 질문의 답변이 아닙니다',
          errorCode: 'answer_not_in_question',
        });
      }
      if (answer.deletedAt) throw this.postDeleted();
    }
    const row = await this.prisma.boardQuestion.update({
      where: { id: questionId },
      data: { acceptedAnswerId: answerId },
      include: QUESTION_INCLUDE,
    });
    return BoardQuestionResponse.from(row, userId);
  }

  private async list(
    where: Prisma.BoardQuestionWhereInput,
    query: PageQuery,
    userId: string | null,
  ): Promise<Paginated<BoardQuestionResponse>> {
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.boardQuestion.count({ where }),
      this.prisma.boardQuestion.findMany({
        where,
        include: QUESTION_INCLUDE,
        orderBy: [...NEWEST_FIRST],
        skip: query.skip,
        take: query.take,
      }),
    ]);
    return Paginated.of(
      rows.map((row) => BoardQuestionResponse.from(row, userId)),
      query,
      total,
    );
  }

  private async findProblemId(
    platform: Platform,
    externalId: string,
  ): Promise<string> {
    const problem = await this.prisma.problem.findUnique({
      where: { platform_externalId: { platform, externalId } },
      select: { id: true },
    });
    if (!problem) throw new NotFoundException('문제를 찾을 수 없습니다');
    return problem.id;
  }

  /** 풀이 기록(통과·실패 모두)이 없으면 403 no_attempts */
  private async requireAttempt(
    userId: string,
    problemId: string,
  ): Promise<void> {
    const attempted = await this.prisma.attempt.findFirst({
      where: { userId, problemId },
      select: { id: true },
    });
    if (!attempted) {
      throw new ForbiddenException({
        message: '이 문제의 풀이 기록이 있어야 글을 쓸 수 있습니다',
        errorCode: 'no_attempts',
      });
    }
  }

  private async findOwnQuestion(id: string, userId: string): Promise<void> {
    const row = await this.prisma.boardQuestion.findUnique({
      where: { id },
      select: { authorId: true, deletedAt: true },
    });
    if (!row) throw this.questionNotFound();
    if (row.deletedAt) throw this.postDeleted();
    if (row.authorId !== userId) throw this.notAuthor();
  }

  private async findOwnAnswer(id: string, userId: string): Promise<void> {
    const row = await this.prisma.boardAnswer.findUnique({
      where: { id },
      select: { authorId: true, deletedAt: true },
    });
    if (!row) throw new NotFoundException('답변을 찾을 수 없습니다');
    if (row.deletedAt) throw this.postDeleted();
    if (row.authorId !== userId) throw this.notAuthor();
  }

  private questionNotFound() {
    return new NotFoundException('질문을 찾을 수 없습니다');
  }

  private postDeleted() {
    return new ConflictException({
      message: '삭제된 글입니다',
      errorCode: 'post_deleted',
    });
  }

  private notAuthor() {
    return new ForbiddenException({
      message: '작성자만 할 수 있습니다',
      errorCode: 'not_author',
    });
  }
}
