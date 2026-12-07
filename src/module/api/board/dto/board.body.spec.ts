import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AcceptBoardAnswerBody,
  CreateBoardAnswerBody,
  CreateBoardQuestionBody,
} from './board.body.js';

const check = async <T extends object>(
  cls: new () => T,
  plain: Record<string, unknown>,
) => {
  const obj = plainToInstance(cls, plain);
  return { obj, errors: await validate(obj, { whitelist: true }) };
};

const ULID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

describe('CreateBoardQuestionBody', () => {
  it('제목 앞뒤 공백을 지우고 spoiler 는 생략할 수 있다', async () => {
    const { obj, errors } = await check(CreateBoardQuestionBody, {
      title: '  왜 느린가요  ',
      body: 'x',
    });
    expect(errors).toHaveLength(0);
    expect(obj.title).toBe('왜 느린가요');
    expect(obj.spoiler).toBeUndefined();
  });

  it('빈 제목(공백만 포함)과 101자 제목은 거절한다', async () => {
    expect(
      (await check(CreateBoardQuestionBody, { title: '   ', body: 'x' }))
        .errors,
    ).not.toHaveLength(0);
    expect(
      (
        await check(CreateBoardQuestionBody, {
          title: 'a'.repeat(101),
          body: 'x',
        })
      ).errors,
    ).not.toHaveLength(0);
    expect(
      (
        await check(CreateBoardQuestionBody, {
          title: 'a'.repeat(100),
          body: 'x',
        })
      ).errors,
    ).toHaveLength(0);
  });

  it('본문은 공백만이면 거절하고 10,001자도 거절하며 앞 공백은 보존한다', async () => {
    expect(
      (await check(CreateBoardQuestionBody, { title: 't', body: ' \n ' }))
        .errors,
    ).not.toHaveLength(0);
    expect(
      (
        await check(CreateBoardQuestionBody, {
          title: 't',
          body: 'a'.repeat(10001),
        })
      ).errors,
    ).not.toHaveLength(0);
    const { obj, errors } = await check(CreateBoardQuestionBody, {
      title: 't',
      body: '    code',
    });
    expect(errors).toHaveLength(0);
    expect(obj.body).toBe('    code');
  });

  it('spoiler 가 boolean 이 아니면 거절한다', async () => {
    const { errors } = await check(CreateBoardQuestionBody, {
      title: 't',
      body: 'b',
      spoiler: 'yes',
    });
    expect(errors).not.toHaveLength(0);
  });
});

describe('CreateBoardAnswerBody', () => {
  it('공백만인 본문은 거절한다', async () => {
    expect(
      (await check(CreateBoardAnswerBody, { body: '  ' })).errors,
    ).not.toHaveLength(0);
    expect(
      (await check(CreateBoardAnswerBody, { body: 'ok' })).errors,
    ).toHaveLength(0);
  });
});

describe('AcceptBoardAnswerBody', () => {
  it('null 은 허용한다 (채택 취소)', async () => {
    expect(
      (await check(AcceptBoardAnswerBody, { answerId: null })).errors,
    ).toHaveLength(0);
  });

  it('26자 id 는 허용하고, 생략·다른 길이는 거절한다', async () => {
    expect(
      (await check(AcceptBoardAnswerBody, { answerId: ULID })).errors,
    ).toHaveLength(0);
    expect((await check(AcceptBoardAnswerBody, {})).errors).not.toHaveLength(0);
    expect(
      (await check(AcceptBoardAnswerBody, { answerId: 'short' })).errors,
    ).not.toHaveLength(0);
  });
});
