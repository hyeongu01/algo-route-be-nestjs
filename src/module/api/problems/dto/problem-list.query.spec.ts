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
  it('기본값: tagsMatch=all, 온도·exclude 없음', () => {
    const { query, failed } = parse({});
    expect(failed).toEqual([]);
    expect(query.tagsMatch).toBe('all');
    expect(query.temperatureMin).toBeUndefined();
    expect(query.temperatureMax).toBeUndefined();
    expect(query.exclude).toBeUndefined();
  });

  it('temperatureMin, temperatureMax 는 숫자로 바꾼다', () => {
    const { query, failed } = parse({
      temperatureMin: '20',
      temperatureMax: '40',
    });
    expect(failed).toEqual([]);
    expect(query.temperatureMin).toBe(20);
    expect(query.temperatureMax).toBe(40);
  });

  it.each([
    ['temperatureMin', { temperatureMin: '-1' }],
    ['temperatureMax', { temperatureMax: '101' }],
    ['temperatureMax', { temperatureMax: '2.5' }],
    ['tagsMatch', { tagsMatch: 'some' }],
    ['exclude', { exclude: 'x'.repeat(27) }],
  ])('%s 가 틀리면 실패 (%j)', (property, plain) => {
    expect(parse(plain).failed).toContain(property);
  });
});
