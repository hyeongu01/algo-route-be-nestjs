import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { TagFilterPageQuery, tagsWhere } from './tag-filter.query.js';

const parse = (plain: Record<string, unknown>) => {
  const query = plainToInstance(TagFilterPageQuery, plain);
  return { query, failed: validateSync(query).map((e) => e.property) };
};

describe('TagFilterPageQuery', () => {
  it('tags=a,b 와 tags=a&tags=b 를 같은 배열로 받는다', () => {
    expect(parse({ tags: 'dp, greedy' }).query.tags).toEqual(['dp', 'greedy']);
    expect(parse({ tags: ['dp', 'greedy'] }).query.tags).toEqual([
      'dp',
      'greedy',
    ]);
  });

  it('tagsMatch 기본값은 all, all·any 만 허용', () => {
    expect(parse({}).query.tagsMatch).toBe('all');
    expect(parse({ tagsMatch: 'any' }).failed).toEqual([]);
    expect(parse({ tagsMatch: 'some' }).failed).toContain('tagsMatch');
  });
});

describe('tagsWhere', () => {
  it('태그가 없으면 조건 없음', () => {
    expect(tagsWhere({ tags: undefined, tagsMatch: 'all' })).toEqual([]);
    expect(tagsWhere({ tags: [], tagsMatch: 'any' })).toEqual([]);
  });

  it('all: 태그마다 조건 (모두 가진 문제)', () => {
    expect(tagsWhere({ tags: ['dp', 'greedy'], tagsMatch: 'all' })).toEqual([
      { tags: { some: { tag: { slug: 'dp' } } } },
      { tags: { some: { tag: { slug: 'greedy' } } } },
    ]);
  });

  it('any: 하나라도 가진 문제', () => {
    expect(tagsWhere({ tags: ['dp', 'greedy'], tagsMatch: 'any' })).toEqual([
      { tags: { some: { tag: { slug: { in: ['dp', 'greedy'] } } } } },
    ]);
  });
});
