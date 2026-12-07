import { HttpException } from '@nestjs/common';
import { PageQuery } from '@/common/pagination/page.query.js';
import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { BoardService } from './board.service.js';

const t = new Date('2026-12-06T00:00:00Z');

const qRow = (over: Record<string, unknown> = {}) => ({
  id: 'q1',
  problemId: 'p1',
  authorId: 'u1',
  title: '제목',
  body: '내용',
  spoiler: false,
  acceptedAnswerId: null,
  createdAt: t,
  editedAt: null,
  deletedAt: null,
  author: { name: 'kim', picture: null },
  problem: { platform: 'leetcode', externalId: 'two-sum', title: 'Two Sum' },
  _count: { answers: 0 },
  ...over,
});

function setup() {
  const prisma = {
    problem: { findUnique: vi.fn().mockResolvedValue({ id: 'p1' }) },
    attempt: { findFirst: vi.fn().mockResolvedValue({ id: 'at1' }) },
    boardQuestion: {
      findUnique: vi.fn(),
      findMany: vi.fn().mockResolvedValue([qRow()]),
      count: vi.fn().mockResolvedValue(1),
      create: vi.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve(qRow(data)),
      ),
      update: vi.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve(qRow(data)),
      ),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    boardAnswer: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: 'a1',
          createdAt: t,
          editedAt: null,
          deletedAt: null,
          author: { name: 'kim', picture: null },
          ...data,
        }),
      ),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const service = new BoardService(prisma as unknown as PrismaService);
  return { service, prisma };
}

const fail = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    const err = e as HttpException;
    const r = err.getResponse() as { errorCode?: string };
    return { status: err.getStatus(), code: r.errorCode };
  }
  throw new Error('should have thrown');
};

describe('BoardService.createQuestion', () => {
  it('풀이 기록이 없으면 403 no_attempts 이고 저장하지 않는다', async () => {
    const { service, prisma } = setup();
    prisma.attempt.findFirst.mockResolvedValue(null);

    const err = await fail(
      service.createQuestion('leetcode', 'two-sum', 'u1', {
        title: 't',
        body: 'b',
      }),
    );

    expect(err).toEqual({ status: 403, code: 'no_attempts' });
    expect(prisma.boardQuestion.create).not.toHaveBeenCalled();
  });

  it('기록이 있으면 작성자·spoiler 기본값으로 저장한다', async () => {
    const { service, prisma } = setup();

    const res = await service.createQuestion('leetcode', 'two-sum', 'u1', {
      title: 't',
      body: 'b',
    });

    expect(prisma.boardQuestion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          problemId: 'p1',
          authorId: 'u1',
          title: 't',
          body: 'b',
          spoiler: false,
        },
      }),
    );
    expect(res).toMatchObject({ mine: true, answerCount: 0, editedAt: null });
  });

  it('없는 문제면 404', async () => {
    const { service, prisma } = setup();
    prisma.problem.findUnique.mockResolvedValue(null);
    expect(
      (
        await fail(
          service.createQuestion('leetcode', 'x', 'u1', {
            title: 't',
            body: 'b',
          }),
        )
      ).status,
    ).toBe(404);
  });
});

describe('BoardService list', () => {
  it('문제별 목록은 삭제 질문 OR 조건, 정렬, skip/take 를 쓰고 total 을 돌려준다', async () => {
    const { service, prisma } = setup();
    const query = Object.assign(new PageQuery(), { page: 2, size: 10 });

    const res = await service.listByProblem('leetcode', 'two-sum', query, null);

    const where = {
      problemId: 'p1',
      OR: [{ deletedAt: null }, { answers: { some: { deletedAt: null } } }],
    };
    expect(prisma.boardQuestion.count).toHaveBeenCalledWith({ where });
    expect(prisma.boardQuestion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 10,
        take: 10,
      }),
    );
    expect(res.total).toBe(1);
    expect(res.items[0].mine).toBe(false);
  });

  it('최근 질문은 삭제되지 않은 것만', async () => {
    const { service, prisma } = setup();

    await service.listRecent(new PageQuery(), 'u1');

    expect(prisma.boardQuestion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null } }),
    );
  });
});

describe('BoardService.updateQuestion', () => {
  it('남의 글이면 403 not_author', async () => {
    const { service, prisma } = setup();
    prisma.boardQuestion.findUnique.mockResolvedValue({
      authorId: 'u9',
      deletedAt: null,
    });
    expect(
      await fail(service.updateQuestion('q1', 'u1', { title: 'n' })),
    ).toEqual({ status: 403, code: 'not_author' });
  });

  it('삭제된 글이면 남의 글이어도 409 post_deleted', async () => {
    const { service, prisma } = setup();
    prisma.boardQuestion.findUnique.mockResolvedValue({
      authorId: 'u9',
      deletedAt: t,
    });
    expect(
      await fail(service.updateQuestion('q1', 'u1', { title: 'n' })),
    ).toEqual({ status: 409, code: 'post_deleted' });
  });

  it('내 글이면 보낸 필드만 바꾸고 editedAt 을 넣는다', async () => {
    const { service, prisma } = setup();
    prisma.boardQuestion.findUnique.mockResolvedValue({
      authorId: 'u1',
      deletedAt: null,
    });

    await service.updateQuestion('q1', 'u1', { title: 'new' });

    const arg = prisma.boardQuestion.update.mock.calls[0][0] as {
      data: Record<string, unknown>;
    };
    expect(arg.data).toEqual({ title: 'new', editedAt: expect.any(Date) });
  });
});

describe('BoardService.deleteQuestion', () => {
  it('항상 soft delete 만 한다', async () => {
    const { service, prisma } = setup();
    prisma.boardQuestion.findUnique.mockResolvedValue({
      authorId: 'u1',
      deletedAt: null,
    });

    await service.deleteQuestion('q1', 'u1');

    expect(prisma.boardQuestion.updateMany).toHaveBeenCalledWith({
      where: { id: 'q1', deletedAt: null },
      data: { deletedAt: expect.any(Date) },
    });
    expect(prisma.boardQuestion.delete).not.toHaveBeenCalled();
    expect(prisma.boardQuestion.deleteMany).not.toHaveBeenCalled();
  });

  it('경쟁으로 count 가 0 이면 409', async () => {
    const { service, prisma } = setup();
    prisma.boardQuestion.findUnique.mockResolvedValue({
      authorId: 'u1',
      deletedAt: null,
    });
    prisma.boardQuestion.updateMany.mockResolvedValue({ count: 0 });
    expect(await fail(service.deleteQuestion('q1', 'u1'))).toEqual({
      status: 409,
      code: 'post_deleted',
    });
  });

  it('이미 삭제됨 409, 없는 질문 404', async () => {
    const { service, prisma } = setup();
    prisma.boardQuestion.findUnique.mockResolvedValueOnce({
      authorId: 'u1',
      deletedAt: t,
    });
    expect(await fail(service.deleteQuestion('q1', 'u1'))).toEqual({
      status: 409,
      code: 'post_deleted',
    });
    prisma.boardQuestion.findUnique.mockResolvedValueOnce(null);
    expect((await fail(service.deleteQuestion('q1', 'u1'))).status).toBe(404);
  });
});

describe('BoardService.createAnswer', () => {
  it('없는 질문 404, 삭제된 질문 409, 풀이 기록 없음 403', async () => {
    const { service, prisma } = setup();
    const body = { body: 'b' };

    prisma.boardQuestion.findUnique.mockResolvedValueOnce(null);
    expect((await fail(service.createAnswer('q1', 'u1', body))).status).toBe(
      404,
    );

    prisma.boardQuestion.findUnique.mockResolvedValueOnce({
      problemId: 'p1',
      deletedAt: t,
    });
    expect(await fail(service.createAnswer('q1', 'u1', body))).toEqual({
      status: 409,
      code: 'post_deleted',
    });

    prisma.boardQuestion.findUnique.mockResolvedValueOnce({
      problemId: 'p1',
      deletedAt: null,
    });
    prisma.attempt.findFirst.mockResolvedValueOnce(null);
    expect(await fail(service.createAnswer('q1', 'u1', body))).toEqual({
      status: 403,
      code: 'no_attempts',
    });
    expect(prisma.boardAnswer.create).not.toHaveBeenCalled();
  });

  it('기록이 있으면 저장하고 채택 전 응답을 돌려준다', async () => {
    const { service, prisma } = setup();
    prisma.boardQuestion.findUnique.mockResolvedValue({
      problemId: 'p1',
      deletedAt: null,
    });

    const res = await service.createAnswer('q1', 'u1', { body: 'b' });

    expect(prisma.attempt.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', problemId: 'p1' } }),
    );
    expect(res).toMatchObject({ mine: true, accepted: false, body: 'b' });
  });
});

describe('BoardService.deleteAnswer', () => {
  it('채택된 답변도 soft delete 하고 질문은 건드리지 않는다', async () => {
    const { service, prisma } = setup();
    prisma.boardAnswer.findUnique.mockResolvedValue({
      authorId: 'u1',
      deletedAt: null,
    });

    await service.deleteAnswer('a1', 'u1');

    expect(prisma.boardAnswer.updateMany).toHaveBeenCalledWith({
      where: { id: 'a1', deletedAt: null },
      data: { deletedAt: expect.any(Date) },
    });
    expect(prisma.boardQuestion.update).not.toHaveBeenCalled();
    expect(prisma.boardQuestion.updateMany).not.toHaveBeenCalled();
  });

  it('count 0 이면 409', async () => {
    const { service, prisma } = setup();
    prisma.boardAnswer.findUnique.mockResolvedValue({
      authorId: 'u1',
      deletedAt: null,
    });
    prisma.boardAnswer.updateMany.mockResolvedValue({ count: 0 });
    expect(await fail(service.deleteAnswer('a1', 'u1'))).toEqual({
      status: 409,
      code: 'post_deleted',
    });
  });
});

describe('BoardService.acceptAnswer', () => {
  const own = (prisma: ReturnType<typeof setup>['prisma']) =>
    prisma.boardQuestion.findUnique.mockResolvedValue({
      authorId: 'u1',
      deletedAt: null,
    });

  it('질문 작성자가 아니면 403', async () => {
    const { service, prisma } = setup();
    prisma.boardQuestion.findUnique.mockResolvedValue({
      authorId: 'u9',
      deletedAt: null,
    });
    expect(await fail(service.acceptAnswer('q1', 'u1', 'a1'))).toEqual({
      status: 403,
      code: 'not_author',
    });
  });

  it('다른 질문의 답변이면 400, 삭제된 답변이면 409', async () => {
    const { service, prisma } = setup();
    own(prisma);
    prisma.boardAnswer.findFirst.mockResolvedValueOnce(null);
    expect(await fail(service.acceptAnswer('q1', 'u1', 'a1'))).toEqual({
      status: 400,
      code: 'answer_not_in_question',
    });

    prisma.boardAnswer.findFirst.mockResolvedValueOnce({
      id: 'a1',
      deletedAt: t,
    });
    expect(await fail(service.acceptAnswer('q1', 'u1', 'a1'))).toEqual({
      status: 409,
      code: 'post_deleted',
    });
    expect(prisma.boardQuestion.update).not.toHaveBeenCalled();
  });

  it('고르면 acceptedAnswerId 만 바꾸고 editedAt 은 건드리지 않는다', async () => {
    const { service, prisma } = setup();
    own(prisma);
    prisma.boardAnswer.findFirst.mockResolvedValue({
      id: 'a1',
      deletedAt: null,
    });

    await service.acceptAnswer('q1', 'u1', 'a1');

    expect(prisma.boardQuestion.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { acceptedAnswerId: 'a1' } }),
    );
  });

  it('null 이면 answer 조회 없이 채택을 취소한다', async () => {
    const { service, prisma } = setup();
    own(prisma);

    await service.acceptAnswer('q1', 'u1', null);

    expect(prisma.boardAnswer.findFirst).not.toHaveBeenCalled();
    expect(prisma.boardQuestion.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { acceptedAnswerId: null } }),
    );
  });
});
