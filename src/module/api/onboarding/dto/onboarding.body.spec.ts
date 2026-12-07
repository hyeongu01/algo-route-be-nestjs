import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { OnboardingBody } from './onboarding.body.js';

const check = (plain: unknown) =>
  validateSync(plainToInstance(OnboardingBody, plain), { whitelist: true });

const answer = { platform: 'leetcode', externalId: 'two-sum', easy: true };

describe('OnboardingBody', () => {
  it('정상 요청은 통과한다', () => {
    expect(check({ answers: [answer] })).toEqual([]);
  });

  it('answers 가 0개면 실패한다', () => {
    expect(check({ answers: [] })).not.toEqual([]);
  });

  it('answers 가 21개면 실패한다', () => {
    expect(check({ answers: Array(21).fill(answer) })).not.toEqual([]);
    expect(check({ answers: Array(20).fill(answer) })).toEqual([]);
  });

  it('잘못된 platform 이면 실패한다', () => {
    expect(
      check({ answers: [{ ...answer, platform: 'baekjoon' }] }),
    ).not.toEqual([]);
  });

  it('easy 가 boolean 이 아니거나 externalId 가 비면 실패한다', () => {
    expect(check({ answers: [{ ...answer, easy: 'yes' }] })).not.toEqual([]);
    expect(check({ answers: [{ ...answer, externalId: '' }] })).not.toEqual([]);
  });
});
