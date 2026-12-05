import type { Attempt } from '@/lib/prisma/generated/client.js';
import {
  type ProblemWithTags,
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
  spice: 1,
  summary: '0을 뒤로 옮긴다',
  constraints: '1 ≤ n ≤ 10^4',
  meta: { questionId: 283, difficulty: 'easy', isPaidOnly: false },
  createdAt: at('2026-12-01T00:00:00Z'),
  updatedAt: at('2026-12-01T00:00:00Z'),
  tags: [{ tag: { id: 't1', slug: 'array', name: '배열' } }],
};

const attempt = (over: Partial<Attempt>): Attempt => ({
  id: 'a1',
  userId: 'u1',
  problemId: 'p1',
  result: 'failed',
  language: 'python',
  code: 'pass',
  memo: '',
  seconds: null,
  blocker: null,
  createdAt: at('2026-12-05T00:00:00Z'),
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

  it('내 체감 맵기 투표를 myVote 로', () => {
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
  it('플랫폼에 맞는 meta 만 채우고, 비로그인이면 my 는 null', () => {
    const item = toListItem(leetcode, null);
    expect(item.leetcode).toEqual({
      questionId: 283,
      difficulty: 'easy',
      isPaidOnly: false,
    });
    expect(item.programmers).toBeNull();
    expect(item.tags).toEqual([{ slug: 'array', name: '배열' }]);
    expect(item.my).toBeNull();
    expect(item).not.toHaveProperty('summary');
  });

  it('programmers 문제는 programmers 만 채운다', () => {
    const item = toListItem(
      { ...leetcode, platform: 'programmers', meta: { level: 2 } },
      [],
    );
    expect(item.leetcode).toBeNull();
    expect(item.programmers).toEqual({ level: 2 });
    expect(item.my?.status).toBe('unsolved');
  });

  it('meta 형식이 틀리면 예외 (잘못된 데이터를 그대로 내보내지 않는다)', () => {
    expect(() =>
      toListItem({ ...leetcode, meta: { level: 2 } }, null),
    ).toThrow();
  });
});

describe('toDetail', () => {
  it('요약·제한과 내 기록 전체를 담는다', () => {
    const detail = toDetail(leetcode, [
      attempt({ id: 'a2', result: 'solved', seconds: 300 }),
    ]);
    expect(detail.summary).toBe('0을 뒤로 옮긴다');
    expect(detail.constraints).toBe('1 ≤ n ≤ 10^4');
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
