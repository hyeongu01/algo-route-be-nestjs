import type { Prisma } from '@/lib/prisma/generated/client.js';

export const BOARD_AUTHOR = { select: { name: true, picture: true } } as const;

export const QUESTION_INCLUDE = {
  author: BOARD_AUTHOR,
  problem: { select: { platform: true, externalId: true, title: true } },
  _count: { select: { answers: { where: { deletedAt: null } } } },
} satisfies Prisma.BoardQuestionInclude;

export const QUESTION_DETAIL_INCLUDE = {
  ...QUESTION_INCLUDE,
  answers: {
    include: { author: BOARD_AUTHOR },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.BoardQuestionInclude;

export const ANSWER_INCLUDE = {
  author: BOARD_AUTHOR,
} satisfies Prisma.BoardAnswerInclude;

export type BoardQuestionRow = Prisma.BoardQuestionGetPayload<{
  include: typeof QUESTION_INCLUDE;
}>;
export type BoardQuestionDetailRow = Prisma.BoardQuestionGetPayload<{
  include: typeof QUESTION_DETAIL_INCLUDE;
}>;
export type BoardAnswerRow = Prisma.BoardAnswerGetPayload<{
  include: typeof ANSWER_INCLUDE;
}>;
