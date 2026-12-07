import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { MyProblemsQuery } from './my-problems.query.js';

/** 쿼리 문자열처럼 문자열 값으로 넣는다 (전역 ValidationPipe 의 transform 과 같게) */
const parse = (plain: Record<string, string>) => {
  const query = plainToInstance(MyProblemsQuery, plain);
  const errors = validateSync(query, { whitelist: true });
  return { query, failed: errors.map((e) => e.property) };
};

describe('MyProblemsQuery', () => {
  it('기본값: sort=lastAttemptedAt, status 없음', () => {
    const { query, failed } = parse({});
    expect(failed).toEqual([]);
    expect(query.sort).toBe('lastAttemptedAt');
    expect(query.status).toBeUndefined();
    expect([query.page, query.size]).toEqual([1, 20]);
  });

  it('올바른 값은 통과', () => {
    const { query, failed } = parse({
      status: 'failed',
      sort: 'firstSolvedAt',
    });
    expect(failed).toEqual([]);
    expect([query.status, query.sort]).toEqual(['failed', 'firstSolvedAt']);
  });

  it.each([
    ['status', { status: 'unsolved' }],
    ['sort', { sort: 'title' }],
    ['size', { size: '101' }],
  ])('%s 가 틀리면 실패 (%j)', (property, plain) => {
    expect(parse(plain).failed).toContain(property);
  });
});
