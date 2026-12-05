# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent claude`, which also updates them: the mistakes agents make in Nest apps, with recipes checked on the released packages. An agent loads a skill when a task matches it.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

A route handler can return a web `Response`, a `ReadableStream` or an async generator, and Nest streams it as it's produced (https://docs.nestjs.com/http/streaming-responses.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

In this project, `src/main.ts` creates the app and listens on `PORT` (3000 by default), `src/app/app.module.ts` is the root module that imports the others, and `AppController` and `AppService` are samples. Unit tests sit beside the code as `*.spec.ts` and the e2e test is in `test/`; Vitest runs them (`npm test`, `npm run test:e2e`).

When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites.

## 이 프로젝트의 규칙

프론트(`../algo-route`)는 Swagger JSON(`/{area}/{version}/docs`)에서 `openapi-typescript` 로 타입을 생성한다. 그래서 Swagger 문서가 실제 응답과 다르면 프론트 타입이 틀린다. 아래 규칙은 이걸 지키기 위한 것이다.

### 라우트와 버전
- 경로는 `/{area}/{version}/...` (예: `/api/v1/users/me`). 영역은 `api`(사용자), `ai`, `cms`.
- 영역·버전은 `src/app/app.routes.ts` 의 `apiGroups` 한 곳에서 정한다. 라우팅, `AppModule` imports, Swagger 문서가 모두 여기서 만들어진다.
- 새 기능 모듈은 영역 묶음 모듈(예: `ApiV1Module`)의 `imports` **와** `apiGroups` 의 `children` 에 둘 다 넣는다. `children` 에 빠지면 경로 prefix 가 붙지 않는다.
- Nest 의 `@Version` 은 쓰지 않는다 (버전이 영역 앞에 붙어 `/v1/api/...` 가 된다).

### 응답 형식
- 모든 HTTP 응답은 공용 형식이다 (`src/common/response/`).
  - 정상: `{ statusCode, timestamp, message: 'ok', data }` — `ResponseInterceptor` 가 감싼다. 핸들러는 `data` 에 들어갈 값만 반환한다.
  - 에러: `{ statusCode, timestamp, message, error: { name, code?, details? } }` — `HttpExceptionFilter` 가 만든다. `message` 는 Nest 예외의 message. 에러는 Nest 의 `HttpException`(NotFoundException 등)으로 던진다.
- **정상 응답 문서화는 `@ApiOkResponse` 대신 `@ApiSuccessResponse(타입)`** 을 쓴다 (배열이면 `{ isArray: true }`). `@ApiOkResponse({ type })` 는 감싸기 전 모양을 문서화해서 실제 응답과 달라진다.
- 에러 응답 문서화(`@ApiNotFoundResponse` 등)에는 `type: ErrorResponse` 를 넣는다.
- 감싸지 않는 라우트(HTML, 파일 등)에는 `@RawResponse()`. `@Redirect()`, SSE, 스트림, 204 는 자동으로 제외된다.
- 프론트가 에러 종류로 분기해야 하면 예외에 `errorCode` 를 담는다 (`error.code` 로 나간다).

### Swagger 설명
- 라우트의 summary, description 은 `@ApiOperation` 대신 **메서드 위 JSDoc 주석**으로 쓴다. `nest-cli.json` 의 `@nestjs/swagger` 플러그인(`introspectComments`)이 빌드할 때 옮긴다.
  ```ts
  /**
   * 로그인 수단 연동 해제            ← summary (첫 문단)
   *
   * @remarks 마지막 하나는 해제할 수 없다.   ← description
   */
  @Delete(':id')
  ```
- 플러그인은 `nest build`/`nest start` 에서만 돈다. 문서를 확인하려면 이 명령으로 띄운다 (vitest 는 플러그인 없이 돈다).

### 응답 DTO
- 응답 클래스는 기능 폴더의 `type/{이름}.response.type.ts` 에 두고, 엔티티에서 바꾸는 정적 메서드(`from`, `fromUser` 등)를 둔다. Prisma 모델을 그대로 반환하지 않는다 (공개할 필드만).
- 모든 필드에 `@ApiProperty` 를 단다. nullable 필드는 `nullable: true` 와 `type` 을 명시한다.
- 날짜·시각은 `DateResponse`(`src/common/type/date.response.type.ts`)로 내보낸다. 프론트는 `utc`(epoch 밀리초)만 쓰고, `formatted` 는 디버깅 전용이다.

### 인증
- 라이브러리(`@nestjs/authentication`)의 전역 가드는 꺼져 있다. 영역마다 가드를 따로 둔다 (`src/lib/auth/guards/`).
- 사용자 API 컨트롤러에는 `@ApiAuth()` 를 붙인다. **빠뜨리면 그 컨트롤러는 로그인 없이 열린다.** 그 안에서 공개할 라우트만 `@Public()`.
- 로그인 사용자는 `@CurrentUser()` 로 받는다. `@Public`, `@CurrentUser` 는 `src/lib/auth/decorators/` 의 것을 쓴다 (라이브러리의 것, `AuthenticationContext.requireUser()` 는 전역 가드가 없어서 비어 있다). 서비스에는 사용자를 인자로 넘긴다.

## Production data: NestJS Observe

This app's production telemetry - traces, errors, logs and metrics - goes to [NestJS Observe](https://observe.nestjs.com). Until `ObserveModule` is registered in `src/app.module.ts`, nothing is sent: `npx @nestjs/observe link` sets it up in one step - it installs `@nestjs/observe`, wires it into the app, and writes the key pair (`OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`) to `.env`.

When a task depends on how the app behaves in production - an error users hit, a slow endpoint, a failing job, whether a release made things worse - work from that data, not from the code alone:

- The Observe MCP server answers those questions directly: errors with their traces and logs, slow operations, jobs, and what a release changed (`find_regressions`, `diff_release`). It is included on the Pro plan and above. In Claude Code: `claude mcp add observe --transport http https://observe-api.nestjs.com/mcp`, and the client opens a browser to approve. Other clients: https://www.observe.nestjs.com/documentation/mcp
- Without it, the user can open the request or error in the Observe dashboard and click **Copy agent prompt**, which hands over that page's trace, stack and logs as text.
