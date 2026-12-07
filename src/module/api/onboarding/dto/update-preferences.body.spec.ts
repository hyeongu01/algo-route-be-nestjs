import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdatePreferencesBody } from './update-preferences.body.js';

const check = (plain: unknown) =>
  validateSync(plainToInstance(UpdatePreferencesBody, plain), {
    whitelist: true,
  });

describe('UpdatePreferencesBody', () => {
  it('빈 객체(전부 생략)는 통과한다', () => {
    expect(check({})).toEqual([]);
  });

  it('정상 값은 통과한다', () => {
    expect(
      check({ platforms: ['leetcode', 'programmers'], defaultLanguage: 'cpp' }),
    ).toEqual([]);
  });

  it('defaultLanguage: null 은 통과한다', () => {
    expect(check({ defaultLanguage: null })).toEqual([]);
  });

  it('platforms 가 빈 배열이면 실패한다', () => {
    expect(check({ platforms: [] })).not.toEqual([]);
  });

  it('platforms 에 중복이 있으면 실패한다', () => {
    expect(check({ platforms: ['leetcode', 'leetcode'] })).not.toEqual([]);
  });

  it('잘못된 enum 이면 실패한다', () => {
    expect(check({ platforms: ['baekjoon'] })).not.toEqual([]);
    expect(check({ defaultLanguage: 'rust' })).not.toEqual([]);
  });
});
