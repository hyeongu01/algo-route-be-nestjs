import { buildRanking, type FirstSolve } from './ranking.calc.js';

const NOW = new Date('2026-12-07T15:30:00Z'); // KST 12-08 00:30
const solve = (
  userId: string,
  problemId: string,
  temperature: number,
  solvedAt: string,
  platform: FirstSolve['platform'] = 'leetcode',
): FirstSolve => ({
  userId,
  problemId,
  platform,
  temperature,
  solvedAt: new Date(solvedAt),
});

describe('buildRanking', () => {
  it('점수는 문제별 온도 구간 점수의 합', () => {
    const [e] = buildRanking(
      [
        solve('u1', 'a', 10, '2026-12-07T10:00:00Z'),
        solve('u1', 'b', 50, '2026-12-07T10:00:00Z'),
        solve('u1', 'c', 90, '2026-12-07T10:00:00Z'),
      ],
      'all',
      NOW,
    );
    expect([e.solved, e.score]).toEqual([3, 10]);
  });

  it('weekly 경계 (KST 12-02 00:00 포함, 12-01 23:59 제외)', () => {
    const [e] = buildRanking(
      [
        solve('u1', 'a', 50, '2026-12-01T15:00:01Z'), // KST 12-02 00:00:01
        solve('u1', 'b', 50, '2026-12-01T14:59:00Z'), // KST 12-01 23:59
      ],
      'weekly',
      NOW,
    );
    expect([e.solved, e.weeklySolved, e.weeklyScore]).toEqual([2, 1, 3]);
  });

  it('weekly 는 최근 7일에 푼 게 없는 사용자를 뺀다, all 은 빼지 않는다', () => {
    const solves = [solve('u1', 'a', 50, '2026-11-01T00:00:00Z')];
    expect(buildRanking(solves, 'weekly', NOW)).toEqual([]);
    expect(buildRanking(solves, 'all', NOW)).toHaveLength(1);
  });

  it('동점은 같은 rank, 먼저 도달한 쪽이 위, 다음은 rank 3', () => {
    const r = buildRanking(
      [
        solve('u2', 'a', 50, '2026-12-06T00:00:00Z'),
        solve('u1', 'b', 50, '2026-12-07T00:00:00Z'),
        solve('u3', 'c', 10, '2026-12-07T00:00:00Z'),
      ],
      'all',
      NOW,
    );
    expect(r.map((e) => [e.userId, e.rank])).toEqual([
      ['u2', 1],
      ['u1', 1],
      ['u3', 3],
    ]);
  });

  it('streak: 오늘·어제·그제 → 3', () => {
    const [e] = buildRanking(
      [
        solve('u1', 'a', 50, '2026-12-07T01:00:00Z'),
        solve('u1', 'b', 50, '2026-12-06T01:00:00Z'),
        solve('u1', 'c', 50, '2026-12-05T01:00:00Z'),
      ],
      'all',
      NOW,
    );
    expect(e.streak).toBe(3);
  });

  it('platforms 는 enum 순서', () => {
    const [e] = buildRanking(
      [
        solve('u1', 'a', 50, '2026-12-07T01:00:00Z', 'leetcode'),
        solve('u1', 'b', 50, '2026-12-07T01:00:00Z', 'programmers'),
      ],
      'all',
      NOW,
    );
    expect(e.platforms).toEqual(['programmers', 'leetcode']);
  });
});
