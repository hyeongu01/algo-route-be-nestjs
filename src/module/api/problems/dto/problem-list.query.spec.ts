import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ProblemListQuery } from './problem-list.query.js';

/** 쿼리 문자열처럼 문자열 값으로 넣는다 (전역 ValidationPipe 의 transform 과 같게) */
const parse = (plain: Record<string, string>) => {
  const query = plainToInstance(ProblemListQuery, plain);
  const errors = validateSync(query, { whitelist: true });
  return { query, failed: errors.map((e) => e.property) };
};

describe('ProblemListQuery 추가 필터', () => {
  it('기본값: tagsMatch=all, 맵기·exclude 없음', () => {
    const { query, failed } = parse({});
    expect(failed).toEqual([]);
    expect(query.tagsMatch).toBe('all');
    expect(query.spiceMin).toBeUndefined();
    expect(query.spiceMax).toBeUndefined();
    expect(query.exclude).toBeUndefined();
  });

  it('spiceMin, spiceMax 는 숫자로 바꾼다', () => {
    const { query, failed } = parse({ spiceMin: '2', spiceMax: '4' });
    expect(failed).toEqual([]);
    expect(query.spiceMin).toBe(2);
    expect(query.spiceMax).toBe(4);
  });

  it.each([
    ['spiceMin', { spiceMin: '0' }],
    ['spiceMax', { spiceMax: '6' }],
    ['spiceMax', { spiceMax: '2.5' }],
    ['tagsMatch', { tagsMatch: 'some' }],
    ['exclude', { exclude: 'x'.repeat(27) }],
  ])('%s 가 틀리면 실패 (%j)', (property, plain) => {
    expect(parse(plain).failed).toContain(property);
  });
});
