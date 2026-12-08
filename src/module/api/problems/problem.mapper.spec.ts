import {
  type AttemptWithAnalysis,
  type ProblemWithTags,
  toAttempt,
  toDetail,
  toListItem,
  toMyStatus,
} from './problem.mapper.js';

const at = (iso: string) => new Date(iso);

const leetcode: ProblemWithTags = {
  id: 'p1',
  platform: 'leetcode',
  externalId: 'move-zeroes',
  title: 'Move Zeroes',
  url: 'https://leetcode.com/problems/move-zeroes',
  temperature: 1,
  summary: '0을 뒤로 옮긴다',
  constraints: '1 ≤ n ≤ 10^4',
  createdAt: at('2026-12-01T00:00:00Z'),
  updatedAt: at('2026-12-01T00:00:00Z'),
  tags: [{ tag: { id: 't1', slug: 'array', name: '배열' } }],
};

const attempt = (over: Partial<AttemptWithAnalysis>): AttemptWithAnalysis => ({
  id: 'a1',
  userId: 'u1',
  problemId: 'p1',
  result: 'failed',
  language: 'python',
  code: 'pass',
  memo: '',
  seconds: null,
  blocker: null,
  temperature: 1,
  tagIds: ['t1'],
  createdAt: at('2026-12-05T00:00:00Z'),
  aiAnalysis: null,
  ...over,
});

describe('toMyStatus', () => {
  it('기록이 없으면 unsolved', () => {
    expect(toMyStatus([])).toEqual({
      status: 'unsolved',
      attemptCount: 0,
      lastAttemptedAt: null,
      myVote: null,
    });
  });

  it('상태 우선순위 solved > in_progress > failed > unsolved', () => {
    const failed = [attempt({ result: 'failed' })];
    const solved = [attempt({ result: 'solved' }), ...failed];
    expect(toMyStatus(solved, null, true).status).toBe('solved');
    expect(toMyStatus(failed, null, true).status).toBe('in_progress');
    expect(toMyStatus([], null, true)).toMatchObject({
      status: 'in_progress',
      attemptCount: 0,
      lastAttemptedAt: null,
    });
    expect(toMyStatus(failed, null, false).status).toBe('failed');
  });

  it('내 체감 온도 투표를 myVote 로', () => {
    expect(toMyStatus([attempt({})], 'harder').myVote).toBe('harder');
  });

  it('통과가 없으면 failed', () => {
    expect(toMyStatus([attempt({}), attempt({})]).status).toBe('failed');
  });

  it('통과가 한 번이라도 있으면 solved (최신이 실패여도)', () => {
    const result = toMyStatus([
      attempt({ result: 'failed', createdAt: at('2026-12-05T00:00:00Z') }),
      attempt({ result: 'solved', createdAt: at('2026-12-01T00:00:00Z') }),
    ]);
    expect(result.status).toBe('solved');
    expect(result.attemptCount).toBe(2);
    expect(result.lastAttemptedAt?.utc).toBe(
      Date.parse('2026-12-05T00:00:00Z'),
    );
  });
});

describe('toListItem', () => {
  it('공개 필드만 담고, 비로그인이면 my 는 null', () => {
    const item = toListItem(leetcode, null);
    expect(item).toMatchObject({
      platform: 'leetcode',
      externalId: 'move-zeroes',
      title: 'Move Zeroes',
      url: 'https://leetcode.com/problems/move-zeroes',
      temperature: 1,
    });
    expect(item.tags).toEqual([{ slug: 'array', name: '배열' }]);
    expect(item.my).toBeNull();
    expect(item).not.toHaveProperty('summary');
  });

  it('로그인했으면 기록이 없어도 my 를 채운다', () => {
    expect(toListItem(leetcode, []).my?.status).toBe('unsolved');
  });
});

describe('toDetail', () => {
  it('내 기록 전체를 담고, AI 평가 문맥(summary·constraints)은 내보내지 않는다', () => {
    const detail = toDetail(leetcode, [
      attempt({ id: 'a2', result: 'solved', seconds: 300 }),
    ]);
    expect(detail).not.toHaveProperty('summary');
    expect(detail).not.toHaveProperty('constraints');
    expect(detail.my?.status).toBe('solved');
    expect(detail.my?.attempts).toEqual([
      expect.objectContaining({ id: 'a2', result: 'solved', seconds: 300 }),
    ]);
  });

  it('비로그인이면 my 는 null', () => {
    expect(toDetail(leetcode, null).my).toBeNull();
  });

  it('내 투표를 my.myVote 로', () => {
    expect(toDetail(leetcode, [attempt({})], 'easier').my?.myVote).toBe(
      'easier',
    );
  });
});

describe('toAttempt', () => {
  it('분석하지 않았으면 aiAnalysis 는 null', () => {
    expect(toAttempt(attempt({})).aiAnalysis).toBeNull();
  });

  it('저장된 분석을 aiAnalysis 로 담는다', () => {
    const result = toAttempt(
      attempt({
        aiAnalysis: {
          attemptId: 'a1',
          summary: '요약',
          timeComplexity: 'O(n)',
          suggestions: ['제안'],
          createdAt: at('2026-12-06T00:00:00Z'),
        },
      }),
    );
    expect(result.aiAnalysis).toEqual({
      summary: '요약',
      timeComplexity: 'O(n)',
      suggestions: ['제안'],
      createdAt: expect.objectContaining({
        utc: Date.parse('2026-12-06T00:00:00Z'),
      }),
    });
  });
});

describe('toDetail 진행 중 풀이', () => {
  const draft = {
    id: 'd1',
    userId: 'u1',
    problemId: 'p1',
    language: null,
    code: 'x',
    memo: '',
    seconds: 30,
    createdAt: at('2026-12-07T00:00:00Z'),
    updatedAt: at('2026-12-07T00:10:00Z'),
  };

  it('currentAttempt 로 담고 status 는 in_progress, attempts 에는 넣지 않는다', () => {
    const detail = toDetail(
      leetcode,
      [attempt({ result: 'failed' })],
      null,
      draft,
    );
    expect(detail.my?.status).toBe('in_progress');
    expect(detail.my?.attempts).toHaveLength(1);
    expect(detail.my?.currentAttempt).toMatchObject({
      id: 'd1',
      language: null,
      code: 'x',
      seconds: 30,
    });
  });

  it('진행 중 풀이가 없으면 currentAttempt 는 null', () => {
    expect(toDetail(leetcode, []).my?.currentAttempt).toBeNull();
  });
});
