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

describe('AiFeaturesController (HTTP, 가짜 Redis)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const client = fakeRedis();
    const module = await Test.createTestingModule({
      imports: [AiFeaturesModule],
      providers: [
        { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
        { provide: APP_FILTER, useClass: HttpExceptionFilter },
      ],
    })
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
    expect(second.body.data.recommendations).toHaveLength(1);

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
      .send({ recordId: 'r1' })
      .expect(429);
    expect(over.body.error.details.feature).toBe('analysis');
  });

  it('사용자마다 따로 센다', async () => {
    await post('/ai/analyses').send({ recordId: 'r1' }).expect(200);
    await post('/ai/analyses').send({ recordId: 'r1' }).expect(429);
    await post('/ai/analyses', 'u2').send({ recordId: 'r1' }).expect(200);
  });

  it('잘못된 요청은 400 이고 횟수를 쓰지 않는다', async () => {
    await post('/ai/analyses').send({}).expect(400);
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
