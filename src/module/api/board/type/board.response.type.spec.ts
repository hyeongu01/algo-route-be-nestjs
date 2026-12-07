import type {
  BoardAnswerRow,
  BoardQuestionDetailRow,
} from '../board.include.js';
import {
  BoardAnswerResponse,
  BoardQuestionDetailResponse,
  BoardQuestionResponse,
} from './board.response.type.js';

const t = (n: number) => new Date(Date.UTC(2026, 11, n));

const answer = (over: Partial<BoardAnswerRow> = {}): BoardAnswerRow =>
  ({
    id: 'a1',
    questionId: 'q1',
    authorId: 'u2',
    body: '답',
    spoiler: true,
    createdAt: t(2),
    editedAt: null,
    deletedAt: null,
    author: { name: 'lee', picture: null },
    ...over,
  }) as BoardAnswerRow;

const question = (
  over: Partial<BoardQuestionDetailRow> = {},
): BoardQuestionDetailRow =>
  ({
    id: 'q1',
    problemId: 'p1',
    authorId: 'u1',
    title: '제목',
    body: '내용',
    spoiler: false,
    acceptedAnswerId: null,
    createdAt: t(1),
    editedAt: null,
    deletedAt: null,
    author: { name: 'kim', picture: 'http://x/p.png' },
    problem: { platform: 'leetcode', externalId: 'two-sum', title: 'Two Sum' },
    _count: { answers: 2 },
    answers: [],
    ...over,
  }) as BoardQuestionDetailRow;

describe('BoardQuestionResponse.from', () => {
  it('내 글이면 mine, 작성자는 이름·사진만, editedAt 은 null', () => {
    const res = BoardQuestionResponse.from(question(), 'u1');

    expect(res).toMatchObject({
      id: 'q1',
      deleted: false,
      mine: true,
      title: '제목',
      body: '내용',
      answerCount: 2,
      author: { name: 'kim', picture: 'http://x/p.png' },
      editedAt: null,
    });
    expect(Object.keys(res.author!).sort()).toEqual(['name', 'picture']);
    expect(res).not.toHaveProperty('authorId');
  });

  it('비로그인이거나 남의 글이면 mine 이 false, 고친 글은 editedAt 이 있다', () => {
    const row = question({ editedAt: t(3) });
    expect(BoardQuestionResponse.from(row, null).mine).toBe(false);
    expect(BoardQuestionResponse.from(row, 'u9').mine).toBe(false);
    expect(BoardQuestionResponse.from(row, null).editedAt?.utc).toBe(
      t(3).getTime(),
    );
  });

  it('삭제된 질문은 내용·작성자를 숨기고 나머지는 유지한다', () => {
    const res = BoardQuestionResponse.from(
      question({
        deletedAt: t(5),
        spoiler: true,
        editedAt: t(4),
        acceptedAnswerId: 'a1',
      }),
      'u1',
    );

    expect(res).toMatchObject({
      id: 'q1',
      deleted: true,
      title: '',
      body: '',
      author: null,
      spoiler: false,
      mine: false,
      editedAt: null,
      answerCount: 2,
      acceptedAnswerId: 'a1',
    });
    expect(res.createdAt.utc).toBe(t(1).getTime());
  });
});

describe('BoardAnswerResponse.from', () => {
  it('채택 여부와 mine 을 계산한다', () => {
    expect(BoardAnswerResponse.from(answer(), 'a1', 'u2')).toMatchObject({
      accepted: true,
      mine: true,
      spoiler: true,
    });
    expect(BoardAnswerResponse.from(answer(), null, 'u1')).toMatchObject({
      accepted: false,
      mine: false,
    });
  });

  it('삭제된 답변은 숨기지만 채택 표시는 유지한다', () => {
    const res = BoardAnswerResponse.from(
      answer({ deletedAt: t(6), editedAt: t(4) }),
      'a1',
      'u2',
    );
    expect(res).toMatchObject({
      deleted: true,
      body: '',
      author: null,
      spoiler: false,
      mine: false,
      editedAt: null,
      accepted: true,
    });
  });
});

describe('BoardQuestionDetailResponse.fromDetail', () => {
  it('채택된 답변을 맨 앞에, 나머지는 오래된 순으로 둔다', () => {
    const row = question({
      acceptedAnswerId: 'a3',
      answers: [
        answer({ id: 'a1', createdAt: t(2) }),
        answer({ id: 'a2', createdAt: t(3) }),
        answer({ id: 'a3', createdAt: t(4) }),
      ],
    });

    const res = BoardQuestionDetailResponse.fromDetail(row, null);

    expect(res.answers.map((a) => a.id)).toEqual(['a3', 'a1', 'a2']);
    expect(res.answers[0].accepted).toBe(true);
  });

  it('삭제된 질문의 살아 있는 답변은 그대로, 삭제된 답변은 자리표시', () => {
    const row = question({
      deletedAt: t(9),
      answers: [answer({ id: 'a1' }), answer({ id: 'a2', deletedAt: t(8) })],
    });

    const res = BoardQuestionDetailResponse.fromDetail(row, 'u2');

    expect(res.deleted).toBe(true);
    expect(res.answers[0]).toMatchObject({
      id: 'a1',
      deleted: false,
      body: '답',
      mine: true,
    });
    expect(res.answers[1]).toMatchObject({
      id: 'a2',
      deleted: true,
      body: '',
      author: null,
    });
  });
});
