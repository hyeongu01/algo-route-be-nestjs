import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateAttemptBody } from './create-attempt.body.js';

const parse = (plain: Record<string, unknown>) => {
  const body = plainToInstance(CreateAttemptBody, plain);
  const errors = validateSync(body, { whitelist: true });
  return { body, failed: errors.map((e) => e.property) };
};

const valid = { result: 'failed', language: 'cpp', code: 'int main(){}' };

describe('CreateAttemptBody', () => {
  it('필수 필드만으로 통과한다', () => {
    expect(parse(valid).failed).toEqual([]);
  });

  it('seconds, blocker 에 null 을 보낼 수 있다', () => {
    expect(parse({ ...valid, seconds: null, blocker: null }).failed).toEqual(
      [],
    );
  });

  it('blocker 는 앞뒤 공백을 지우고, 빈 문자열이면 null', () => {
    expect(parse({ ...valid, blocker: '  시간 초과 ' }).body.blocker).toBe(
      '시간 초과',
    );
    expect(parse({ ...valid, blocker: '   ' }).body.blocker).toBeNull();
  });

  it.each([
    ['result', { result: 'accepted' }],
    ['language', { language: 'rust' }],
    ['code', { code: '' }],
    ['seconds', { seconds: -1 }],
    ['seconds', { seconds: 1.5 }],
  ])('%s 가 틀리면 실패 (%j)', (property, over) => {
    expect(parse({ ...valid, ...over }).failed).toContain(property);
  });

  it('필수 필드가 없으면 실패', () => {
    expect(parse({}).failed).toEqual(
      expect.arrayContaining(['result', 'language', 'code']),
    );
  });
});
