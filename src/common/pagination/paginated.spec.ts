import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PageQuery } from './page.query.js';
import { Paginated } from './paginated.js';

describe('Paginated', () => {
  it.each([
    [0, 20, 0],
    [1, 20, 1],
    [20, 20, 1],
    [21, 20, 2],
  ])('total %i, size %i → totalPages %i', (total, size, totalPages) => {
    expect(Paginated.of([], { page: 1, size }, total).pagination).toEqual({
      page: 1,
      size,
      total,
      totalPages,
    });
  });
});

describe('PageQuery', () => {
  const parse = (query: Record<string, string>) => {
    const value = plainToInstance(PageQuery, query);
    return { value, errors: validateSync(value) };
  };

  it('기본값은 page 1, size 20', () => {
    const { value, errors } = parse({});
    expect(errors).toEqual([]);
    expect([value.page, value.size, value.skip, value.take]).toEqual([
      1, 20, 0, 20,
    ]);
  });

  it('문자열 쿼리를 숫자로 바꾸고 skip 을 계산한다', () => {
    const { value } = parse({ page: '3', size: '10' });
    expect([value.skip, value.take]).toEqual([20, 10]);
  });

  it.each([
    { page: '0' },
    { size: '101' },
    { size: '0' },
    { page: '1.5' },
    { page: 'x' },
  ])('%j 은 거부', (query) => {
    expect(parse(query).errors).not.toEqual([]);
  });
});
