import { InvalidProblemMetaError, parseProblemMeta } from './problem-meta.js';

describe('parseProblemMeta', () => {
  describe('leetcode', () => {
    it('알려진 필드만 담아 돌려준다', () => {
      expect(
        parseProblemMeta('leetcode', {
          questionId: 283,
          difficulty: 'easy',
          isPaidOnly: false,
          acRate: 61.2,
        }),
      ).toEqual({ questionId: 283, difficulty: 'easy', isPaidOnly: false });
    });

    it.each([
      ['questionId 없음', { difficulty: 'easy', isPaidOnly: false }],
      [
        'questionId 0',
        { questionId: 0, difficulty: 'easy', isPaidOnly: false },
      ],
      [
        'questionId 문자열',
        { questionId: '283', difficulty: 'easy', isPaidOnly: false },
      ],
      [
        'difficulty 대문자',
        { questionId: 1, difficulty: 'Easy', isPaidOnly: false },
      ],
      ['isPaidOnly 없음', { questionId: 1, difficulty: 'easy' }],
    ])('%s 이면 거부', (_, meta) => {
      expect(() => parseProblemMeta('leetcode', meta)).toThrow(
        InvalidProblemMetaError,
      );
    });
  });

  describe('programmers', () => {
    it('category 는 있으면 담고 없으면 뺀다', () => {
      expect(
        parseProblemMeta('programmers', { level: 2, category: '해시' }),
      ).toEqual({ level: 2, category: '해시' });
      expect(parseProblemMeta('programmers', { level: 0 })).toEqual({
        level: 0,
      });
    });

    it.each([
      ['level 없음', {}],
      ['level 6', { level: 6 }],
      ['level -1', { level: -1 }],
      ['level 소수', { level: 1.5 }],
      ['category 숫자', { level: 1, category: 3 }],
    ])('%s 이면 거부', (_, meta) => {
      expect(() => parseProblemMeta('programmers', meta)).toThrow(
        InvalidProblemMetaError,
      );
    });
  });

  it.each([null, [], 'x', 1])('객체가 아니면(%j) 거부', (value) => {
    expect(() => parseProblemMeta('leetcode', value)).toThrow(
      InvalidProblemMetaError,
    );
  });
});
