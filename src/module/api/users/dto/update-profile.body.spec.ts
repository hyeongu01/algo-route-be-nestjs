import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateProfileBody } from './update-profile.body.js';

const parse = (body: unknown) => {
  const value = plainToInstance(UpdateProfileBody, body);
  return { value, errors: validateSync(value) };
};

describe('UpdateProfileBody', () => {
  it('앞뒤 공백을 지운다', () => {
    const { value, errors } = parse({ name: '  김코딩  ' });
    expect(errors).toEqual([]);
    expect(value.name).toBe('김코딩');
  });

  it('20자 한글 통과', () => {
    expect(parse({ name: '가'.repeat(20) }).errors).toEqual([]);
  });

  it.each([['a'], ['   a  '], ['가'.repeat(21)], [''], [123], ['a\nb']])(
    '%j 거부',
    (name) => {
      expect(parse({ name }).errors).not.toEqual([]);
    },
  );
});
