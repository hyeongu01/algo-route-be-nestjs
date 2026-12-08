import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AnalyzeSolutionBody } from './ai-features.body.js';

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
