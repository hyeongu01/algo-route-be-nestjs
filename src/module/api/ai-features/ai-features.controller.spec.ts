import {
  type INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { HttpExceptionFilter } from '@/common/response/http-exception.filter.js';
import { ResponseInterceptor } from '@/common/response/response.interceptor.js';
import { aiQuotaConfig } from '@/lib/ai-quota/ai-quota.config.js';
import { fakeRedis } from '@/lib/ai-quota/fake-redis.testing.js';
import { ApiAuthGuard } from '@/lib/auth/guards/api-auth.guard.js';
import { PrismaModule } from '@/lib/prisma/prisma.module.js';
import { PrismaService } from '@/lib/prisma/prisma.service.js';
import { RedisService } from '@/lib/redis/redis.service.js';
import { AiFeaturesModule } from './ai-features.module.js';

/** 로그인한 것으로 보고 x-user 헤더의 값을 사용자 id 로 쓴다 (없으면 401) */
const fakeGuard = {
  canActivate: (context: {
    switchToHttp: () => { getRequest: () => Record<string, any> };
  }) => {
    const req = context.switchToHttp().getRequest();
    const id = req.headers['x-user'];
    if (!id) throw new UnauthorizedException();
    req.user = { id };
    return true;
  },
};

const problem = (id: string) => ({
  id,
  platform: 'leetcode',
  externalId: `slug-${id}`,
  title: `문제 ${id}`,
  url: `https://leetcode.com/problems/slug-${id}`,
  temperature: 10,
  tags: [],
});

/** 문제 p1~p4, 기록 r1(u1)·r2(u1)·r3(u2). 분석은 메모리에 저장한다 */
function fakePrisma() {
  const owners: Record<string, string> = { r1: 'u1', r2: 'u1', r3: 'u2' };
  const analyses = new Map<string, Record<string, unknown>>();
  return {
    userPreference: { findUnique: async () => null },
    problem: {
      findMany: async () => ['p1', 'p2', 'p3', 'p4'].map(problem),
    },
    attempt: {
      findFirst: async ({
        where,
      }: {
        where: { id: string; userId: string };
      }) =>
        owners[where.id] === where.userId
          ? { id: where.id, aiAnalysis: analyses.get(where.id) ?? null }
          : null,
    },
    attemptAnalysis: {
      create: async ({ data }: { data: { attemptId: string } }) => {
        const row = { ...data, createdAt: new Date() };
        analyses.set(data.attemptId, row);
        return row;
      },
      findUnique: async ({ where }: { where: { attemptId: string } }) =>
        analyses.get(where.attemptId) ?? null,
    },
  };
}

describe('AiFeaturesController (HTTP, 가짜 Redis·Prisma)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const client = fakeRedis();
    const module = await Test.createTestingModule({
      imports: [PrismaModule, AiFeaturesModule],
      providers: [
        { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
        { provide: APP_FILTER, useClass: HttpExceptionFilter },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma())
      .overrideProvider(RedisService)
      .useValue({ getClient: () => client })
      .overrideProvider(aiQuotaConfig.KEY)
      .useValue({ recommend: 2, analysis: 1 })
      .overrideGuard(ApiAuthGuard)
      .useValue(fakeGuard)
      .compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const post = (path: string, user = 'u1') =>
    request(app.getHttpServer()).post(path).set('x-user', user);

  it('로그인하지 않으면 401', async () => {
    await request(app.getHttpServer()).post('/ai/recommendations').expect(401);
  });

  it('한도까지는 200 더미 응답, 넘으면 429 와 AI_QUOTA_EXCEEDED', async () => {
    await post('/ai/recommendations').expect(200);
    const second = await post('/ai/recommendations').expect(200);
    expect(second.body.data.recommendations).toHaveLength(3);

    const third = await post('/ai/recommendations').expect(429);
    expect(third.body.error.code).toBe('AI_QUOTA_EXCEEDED');
    expect(third.body.error.details).toMatchObject({
      feature: 'recommend',
      limit: 2,
      remaining: 0,
    });
    expect(typeof third.body.error.details.resetAt).toBe('number');
  });

  it('추천과 분석은 따로 센다', async () => {
    await post('/ai/recommendations').expect(200);
    await post('/ai/recommendations').expect(200);
    await post('/ai/recommendations').expect(429);

    await post('/ai/analyses').send({ recordId: 'r1' }).expect(200);
    const over = await post('/ai/analyses')
      .send({ recordId: 'r2' })
      .expect(429);
    expect(over.body.error.details.feature).toBe('analysis');
  });

  it('사용자마다 따로 센다', async () => {
    await post('/ai/analyses').send({ recordId: 'r1' }).expect(200);
    await post('/ai/analyses').send({ recordId: 'r2' }).expect(429);
    await post('/ai/analyses', 'u2').send({ recordId: 'r3' }).expect(200);
  });

  it('잘못된 요청은 400 이고 횟수를 쓰지 않는다', async () => {
    await post('/ai/analyses').send({}).expect(400);
    await post('/ai/recommendations').send({ count: 7 }).expect(400);
    await post('/ai/analyses').send({ recordId: 'r1' }).expect(200);
  });

  it('추천은 문제 식별자·온도·태그를 담고 count 만큼 준다', async () => {
    const res = await post('/ai/recommendations')
      .send({ count: 2 })
      .expect(200);
    expect(res.body.data.recommendations).toHaveLength(2);
    expect(res.body.data.recommendations[0]).toEqual({
      problem: {
        id: 'p1',
        platform: 'leetcode',
        externalId: 'slug-p1',
        title: '문제 p1',
        url: 'https://leetcode.com/problems/slug-p1',
        temperature: 10,
        tags: [],
      },
      reason: expect.any(String),
    });
  });

  it('같은 기록을 다시 분석하면 한도를 쓰지 않고 저장된 결과', async () => {
    const first = await post('/ai/analyses')
      .send({ recordId: 'r1' })
      .expect(200);
    const again = await post('/ai/analyses')
      .send({ recordId: 'r1' })
      .expect(200);
    expect(again.body.data).toEqual(first.body.data);
    expect(first.body.data.createdAt.utc).toEqual(expect.any(Number));
  });

  it('없는 기록이나 남의 기록은 404 attempt_not_found 이고 횟수를 쓰지 않는다', async () => {
    const missing = await post('/ai/analyses')
      .send({ recordId: 'nope' })
      .expect(404);
    expect(missing.body.error.code).toBe('attempt_not_found');
    const others = await post('/ai/analyses')
      .send({ recordId: 'r3' })
      .expect(404);
    expect(others.body.error.code).toBe('attempt_not_found');
    await post('/ai/analyses').send({ recordId: 'r1' }).expect(200);
  });

  it('사용량 조회는 횟수를 줄이지 않는다', async () => {
    await post('/ai/recommendations').expect(200);
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app.getHttpServer())
        .get('/ai/quota')
        .set('x-user', 'u1')
        .expect(200);
      expect(res.body.data.recommend).toMatchObject({ limit: 2, remaining: 1 });
      expect(res.body.data.analysis).toMatchObject({ limit: 1, remaining: 1 });
      expect(res.body.data.recommend.resetAt.utc).toEqual(expect.any(Number));
    }
  });
});
