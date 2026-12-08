import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@/lib/prisma/generated/client.js';
import type { PrismaService } from '@/lib/prisma/prisma.service.js';
import { AttemptDraftsService } from './attempt-drafts.service.js';
import type { FinishAttemptBody } from './dto/attempt-draft.body.js';
import type { ProblemsService } from './problems.service.js';

const at = new Date('2026-12-08T00:00:00Z');
const draft = (over: Record<string, unknown> = {}) => ({
  id: 'd1',
  userId: 'u1',
  problemId: 'p1',
  language: 'python',
  code: '',
  memo: '',
  seconds: 0,
  createdAt: at,
  updatedAt: at,
  ...over,
});

function setup() {
  const prisma = {
    $transaction: vi.fn((fn: (tx: unknown) => unknown) => fn(prisma)),
    attemptDraft: {
      findUnique: vi.fn().mockResolvedValue(null as unknown),
      findUniqueOrThrow: vi.fn().mockResolvedValue(draft()),
      findFirst: vi.fn().mockResolvedValue({ problemId: 'p1' } as unknown),
      create: vi.fn().mockResolvedValue(draft()),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    attempt: { findFirst: vi.fn().mockResolvedValue(null as unknown) },
    userPreference: {
      findUnique: vi.fn().mockResolvedValue({ defaultLanguage: 'python' }),
    },
  };
  const problems = {
    findProblemId: vi.fn().mockResolvedValue('p1'),
    insertAttempt: vi.fn(
      (
        _tx: unknown,
        userId: string,
        problemId: string,
        input: object,
        id: string,
      ) =>
        Promise.resolve({
          id,
          userId,
          problemId,
          temperature: 40,
          tagIds: [],
          createdAt: at,
          memo: '',
          seconds: null,
          blocker: null,
          ...input,
        }),
    ),
  };
  const service = new AttemptDraftsService(
    prisma as unknown as PrismaService,
    problems as unknown as ProblemsService,
  );
  return { prisma, problems, service };
}

const finishBody: FinishAttemptBody = {
  result: 'solved',
  language: 'python',
  code: 'print(1)',
  seconds: 300,
};

/** 진행 중 풀이가 없을 때: 끝난 풀이면 409, 아니면 404 */
async function expectMissing(
  run: (s: ReturnType<typeof setup>) => Promise<unknown>,
  finished: boolean,
) {
  const ctx = setup();
  ctx.prisma.attemptDraft.updateMany.mockResolvedValue({ count: 0 });
  ctx.prisma.attemptDraft.deleteMany.mockResolvedValue({ count: 0 });
  ctx.prisma.attemptDraft.findFirst.mockResolvedValue(null);
  ctx.prisma.attempt.findFirst.mockResolvedValue(
    finished ? { id: 'd1' } : null,
  );
  const error = await run(ctx).catch((e: unknown) => e);
  if (finished) {
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      errorCode: 'attempt_finished',
    });
  } else {
    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toMatchObject({
      errorCode: 'attempt_not_found',
    });
  }
  // 내 풀이인지 userId 로 확인한다
  expect(ctx.prisma.attempt.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: 'd1', userId: 'u1' } }),
  );
}

describe('AttemptDraftsService.start', () => {
  it('없으면 설정의 기본 언어로 만들고 created', async () => {
    const { prisma, service } = setup();
    const result = await service.start('leetcode', 'two-sum', 'u1');
    expect(result.created).toBe(true);
    expect(prisma.attemptDraft.create).toHaveBeenCalledWith({
      data: { userId: 'u1', problemId: 'p1', language: 'python' },
    });
  });

  it('이미 있으면 그걸 준다 (멱등)', async () => {
    const { prisma, service } = setup();
    prisma.attemptDraft.findUnique.mockResolvedValueOnce(draft({ code: 'x' }));
    const result = await service.start('leetcode', 'two-sum', 'u1');
    expect(result).toMatchObject({ created: false, draft: { code: 'x' } });
    expect(prisma.attemptDraft.create).not.toHaveBeenCalled();
  });

  it('동시에 시작해 만들기가 겹치면 먼저 만든 쪽을 준다', async () => {
    const { prisma, service } = setup();
    prisma.attemptDraft.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    prisma.attemptDraft.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(draft({ id: 'd0' }));
    const result = await service.start('leetcode', 'two-sum', 'u1');
    expect(result).toMatchObject({ created: false, draft: { id: 'd0' } });
  });
});

describe('AttemptDraftsService.update', () => {
  it('내 진행 중 풀이의 보낸 필드만 바꾼다', async () => {
    const { prisma, service } = setup();
    await service.update('d1', 'u1', { code: 'x', seconds: 10 });
    expect(prisma.attemptDraft.updateMany).toHaveBeenCalledWith({
      where: { id: 'd1', userId: 'u1' },
      data: { language: undefined, code: 'x', memo: undefined, seconds: 10 },
    });
  });

  it('끝난 풀이면 409, 없거나 남의 풀이면 404', async () => {
    await expectMissing((c) => c.service.update('d1', 'u1', {}), true);
    await expectMissing((c) => c.service.update('d1', 'u1', {}), false);
  });
});

describe('AttemptDraftsService.finish', () => {
  it('진행 중 풀이를 지우고 같은 id 로 완료 기록을 만든다', async () => {
    const { prisma, problems, service } = setup();
    const result = await service.finish('d1', 'u1', finishBody);

    expect(prisma.attemptDraft.deleteMany).toHaveBeenCalledWith({
      where: { id: 'd1', userId: 'u1' },
    });
    expect(problems.insertAttempt).toHaveBeenCalledWith(
      prisma,
      'u1',
      'p1',
      finishBody,
      'd1',
    );
    expect(result).toMatchObject({
      id: 'd1',
      result: 'solved',
      code: 'print(1)',
      aiAnalysis: null,
    });
  });

  it('동시에 끝내 지우기에서 밀리면 기록을 만들지 않는다', async () => {
    const { prisma, problems, service } = setup();
    prisma.attemptDraft.deleteMany.mockResolvedValueOnce({ count: 0 });
    prisma.attempt.findFirst.mockResolvedValueOnce({ id: 'd1' });
    await expect(service.finish('d1', 'u1', finishBody)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(problems.insertAttempt).not.toHaveBeenCalled();
  });

  it('끝난 풀이면 409, 없거나 남의 풀이면 404', async () => {
    await expectMissing((c) => c.service.finish('d1', 'u1', finishBody), true);
    await expectMissing((c) => c.service.finish('d1', 'u1', finishBody), false);
  });
});

describe('AttemptDraftsService.discard', () => {
  it('내 진행 중 풀이를 지운다', async () => {
    const { prisma, service } = setup();
    await service.discard('d1', 'u1');
    expect(prisma.attemptDraft.deleteMany).toHaveBeenCalledWith({
      where: { id: 'd1', userId: 'u1' },
    });
  });

  it('끝난 풀이면 409, 없거나 남의 풀이면 404', async () => {
    await expectMissing((c) => c.service.discard('d1', 'u1'), true);
    await expectMissing((c) => c.service.discard('d1', 'u1'), false);
  });
});
