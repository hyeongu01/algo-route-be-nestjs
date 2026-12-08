import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AnalyzeSolutionBody, RecommendBody } from './ai-features.body.js';

const errorsOf = (plain: Record<string, unknown>) =>
  validate(plainToInstance(AnalyzeSolutionBody, plain), { whitelist: true });

describe('AnalyzeSolutionBody', () => {
  it('recordId 가 있으면 통과', async () => {
    expect(await errorsOf({ recordId: '01ARZ3NDEKTSV4RRFFQ69G5FAV' })).toEqual(
      [],
    );
  });

  it('비었거나 없거나 너무 길면 거절', async () => {
    expect(await errorsOf({ recordId: '' })).not.toHaveLength(0);
    expect(await errorsOf({})).not.toHaveLength(0);
    expect(await errorsOf({ recordId: 'a'.repeat(65) })).not.toHaveLength(0);
  });
});

describe('RecommendBody', () => {
  const recommendErrors = (plain: Record<string, unknown>) =>
    validate(plainToInstance(RecommendBody, plain), { whitelist: true });

  it('비어 있어도 통과 (기본 개수)', async () => {
    expect(await recommendErrors({})).toEqual([]);
  });

  it('count 는 1~6 정수', async () => {
    expect(await recommendErrors({ count: 1 })).toEqual([]);
    expect(await recommendErrors({ count: 6 })).toEqual([]);
    expect(await recommendErrors({ count: 0 })).not.toHaveLength(0);
    expect(await recommendErrors({ count: 7 })).not.toHaveLength(0);
    expect(await recommendErrors({ count: 2.5 })).not.toHaveLength(0);
  });
});
