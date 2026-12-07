# 내 풀이 기록 목록·통계 (백엔드)

- plan: my-records
- branch: feat/my-records
- base-branch: feat/temperature
- frontend-plan: algo-route/docs/api-plans/my-records.md
- status: draft

## 목표

프론트 요청 BR-1(내 풀이 기록 목록)·BR-2(내 풀이 통계)를 구현한다 (`algo-route/docs/api-plans/user.backend-requests.md`). 요청서는 맵기 1~5 기준이라 온도(0~100) 기준으로 바꿨다.

- `GET /api/v1/users/me/problems`: 내가 한 번이라도 시도한 문제를 문제당 1행으로, 시도 날짜·대표 기록과 함께 돌려준다 (마이·추천 화면용).
- `GET /api/v1/users/me/stats`: 푼 문제 수, 온도 구간별·플랫폼별 수, 점수, 연속 일수, 히트맵 등을 집계해 돌려준다 (대시보드·추천 상단용).
- 점수 규칙을 `src/lib/problem/score.ts` 에 두고, KST 날짜 계산과 연속 일수 계산을 순수 함수로 둔다. 나중에 만들 `ranking` 기능(이 브랜치에서 갈라짐)이 그대로 가져다 쓴다.

쓰기 API(`POST .../attempts`, `PUT .../temperature-vote`)는 이미 있다. 이 계획에서는 바꾸지 않는다.

## 결정 사항

1. **모듈 위치**: 새 기능 모듈 `src/module/api/my-records/` (`MyRecordsModule`, `MyRecordsController` = `@Controller('users/me')`). 기존 `ApiUsersController`(`users.controller.ts`)와 `users.module.ts` 는 건드리지 않는다. 같은 `/users/me/*` 아래에 엔드포인트를 붙이는 다른 기능(온보딩, 이름 변경, 설정)과 파일이 겹치지 않게 하려는 것이다. Swagger 태그는 `users`.
   - operationId(Nest 기본값 `<클래스>_<메서드>`): `MyRecordsController_listProblems`, `MyRecordsController_stats`. 프론트가 이 이름을 쓰므로 메서드 이름을 바꾸지 않는다.
2. **인증**: 컨트롤러에 `@ApiAuth()`. 사용자는 `@CurrentUser() user: User` 로 받아 `user.id` 를 서비스에 넘긴다. 비로그인이면 401.
3. **조회 방식: Prisma `groupBy` 로 모아서 메모리에서 계산** (raw SQL 없음).
   - 한 사용자가 시도한 문제 수는 전체 문제 수를 넘지 않는다 (지금 30개, 수천 개까지 문제없음). CMS 온도 감사(`temperature-audit.service.ts`)와 같은 방식이다. 문제 수가 수만 개가 되면 SQL 로 옮긴다 (주석으로 남긴다).
   - 목록의 문제별 집계 (쿼리 2개, `$transaction` 배열로 한 번에):
     ```ts
     attempt.groupBy({ by: ['problemId'], where: { userId },
       _count: { _all: true }, _min: { createdAt: true }, _max: { createdAt: true }, orderBy: { problemId: 'asc' } })
     attempt.groupBy({ by: ['problemId'], where: { userId, result: 'solved' },
       _min: { createdAt: true }, _max: { createdAt: true }, orderBy: { problemId: 'asc' } })
     ```
     → 문제별 `{ problemId, attemptCount, firstAttemptedAt, lastAttemptedAt, firstSolvedAt | null, lastSolvedAt | null }`.
   - 거르기·정렬·자르기는 메모리에서. 그다음 그 페이지의 문제만 조회한다:
     - `problem.findMany({ where: { id: { in: ids } }, include: { tags: TAGS, temperatureVotes: { where: { userId }, select: { vote: true } } } })` (`TAGS` 는 `problems.service.ts` 와 같은 값 `{ include: { tag: true }, orderBy: { tag: { slug: 'asc' } } }` — 그 파일을 고치지 않고 새 서비스에 같은 상수를 둔다)
     - `attempt.findMany({ where: { userId, problemId: { in: ids } }, select: { id, problemId, result, createdAt }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] })` — 가벼운 요약. `my` 계산과 대표 기록 고르기에 쓴다.
     - `attempt.findMany({ where: { id: { in: 대표기록ids } } })` — 대표 기록만 전체 필드(code·memo 포함).
   - 대표 기록(`lastAttempt`): 그 문제의 통과 시도 중 최신, 통과가 없으면 최신 시도 (프론트 `records.ts` 의 `latest` 규칙과 같다).
4. **정렬** (`sort`, 모두 최신이 먼저):
   - `lastAttemptedAt` (기본): `lastAttemptedAt desc, problemId desc`
   - `firstSolvedAt`: `firstSolvedAt desc` (null 은 뒤로), 그다음 `lastAttemptedAt desc, problemId desc`
5. **상태 필터** (`status`): `solved` = 통과 시도가 있음, `failed` = 시도는 있지만 통과 없음. 생략하면 둘 다. (`unsolved` 는 이 목록에 없다 — 시도한 문제만 나온다.)
6. **페이지**: `PageQuery` 상속 (`page` 기본 1, `size` 기본 20·최대 100). 요청서의 "size 상한 올리기"는 하지 않는다. 한 사용자의 시도 문제 수가 적어서, 프론트가 필요하면 `size=100` 으로 끝 페이지까지 이어 받는다. `code`·`memo` 를 빼는 가벼운 응답(`fields=summary`)도 만들지 않는다 (추천의 "온도 적응"이 대표 기록 코드로 분석을 계산한다).
7. **날짜 집계는 KST(Asia/Seoul)**. 한국은 서머타임이 없어서 고정 +9시간으로 계산한다: `new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10)`. 새 파일 `src/common/utils/kst-date.ts` 에 모은다. DB 의 `created_at` 은 `timestamp(3)`(UTC 저장)이고 Prisma 가 `Date` 로 돌려주므로 DB 쪽 시간대 변환은 필요 없다.
8. **"푼 날" = 문제별 첫 통과 시각의 KST 날짜**. 프론트(`analysis.ts`)가 쓰던 기준과 같다. 같은 문제를 다시 풀어도 날짜가 늘지 않아서, 복습을 반복해 연속 일수·점수를 부풀릴 수 없다. 그래서:
   - `activeDays` = 첫 통과 날짜의 서로 다른 개수
   - `streak` = 오늘(KST)에 푼 문제가 있으면 오늘부터, 없으면 어제부터 거꾸로 이어진 날 수. 어제도 없으면 0
   - `weeklySolved` = 첫 통과 날짜가 `[오늘-6일, 오늘]` 안인 문제 수 (달력 주가 아니라 최근 7일)
   - `monthly` = 첫 통과 `YYYY-MM` 별 문제 수, 오래된 달부터, 0인 달은 없음
   - `daily` = 첫 통과 날짜별 문제 수, `[오늘 - 7×heatmapWeeks + 1일, 오늘]` 범위, 0인 날은 없음, 날짜 오름차순
   - `today` = 서버가 쓴 오늘 날짜(KST) — 프론트가 히트맵 끝 칸을 같은 날로 그리게 돌려준다.
9. **점수 규칙** (`src/lib/problem/score.ts`, 이 기능이 소유): 푼 문제(통과 시도가 있는 문제)마다 **지금 문제 온도의 구간** 점수를 더한다. 구간은 20° 단위, 프론트 `src/lib/temperature.ts` 의 `bandOf` 와 같다: `band = min(5, floor(clamp(t, 0, 100) / 20) + 1)` → 1: 0~19°, 2: 20~39°, 3: 40~59°, 4: 60~79°, 5: 80~100°. 점수: 1·2·3·5·6점.
   - 푼 시점이 아니라 **지금 온도**를 쓴다. 관리자가 온도를 바꾸면 점수도 바뀐다 (점수를 저장하지 않고 매번 계산하므로 랭킹과 항상 맞는다).
   - 내보내는 API (ranking 이 쓴다):
     ```ts
     export type TemperatureBand = 1 | 2 | 3 | 4 | 5;
     export const TEMPERATURE_BANDS: readonly TemperatureBand[] = [1, 2, 3, 4, 5];
     /** 구간별 점수 */
     export const BAND_POINTS: Readonly<Record<TemperatureBand, number>> = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 6 };
     /** 온도 → 구간. 범위 밖·소수는 0~100 으로 자르고 반올림한 뒤 계산 */
     export function bandOf(temperature: number): TemperatureBand;
     /** 푼 문제 하나의 점수 */
     export function pointsOf(temperature: number): number;
     /** 푼 문제들(문제당 한 번)의 온도 → 총점 */
     export function scoreOf(temperatures: Iterable<number>): number;
     ```
10. **연속 일수·최근 N일 계산도 순수 함수로** (`src/lib/problem/solve-days.ts`, ranking 이 쓴다):
    ```ts
    /** days: 푼 날(YYYY-MM-DD, KST) 모음. today 에 없으면 어제부터 센다 */
    export function streakOf(days: ReadonlySet<string>, today: string): number;
    /** solveDays: 문제마다 첫 통과 날짜 하나씩. [today-(n-1), today] 안의 개수 */
    export function countInLastDays(solveDays: Iterable<string>, today: string, n?: number /* 7 */): number;
    ```
    `kst-date.ts`:
    ```ts
    export function kstDay(date: Date): string;           // "2026-12-07"
    export function kstMonth(date: Date): string;         // "2026-12"
    export function addDays(day: string, n: number): string; // "2026-12-01", -1 → "2026-11-30"
    ```
11. **내 온도** (`temperature`): 푼 문제의 지금 온도 평균(`avg`)과, 첫 통과가 최근인 10문제의 평균(`recent`, `recentN` = 실제 문제 수 ≤ 10). 푼 문제가 없으면 `null`. 소수 그대로 (반올림은 프론트).
12. **주제별** (`topics`): 모든 태그(이름순, 같으면 slug 순)마다 `solved` = 내가 푼 그 태그 문제 수, `unsolved` = 그 태그 문제 수 − `solved` (시도 안 한 문제 포함), `lastSolvedAt` = 그 태그 문제들의 마지막 통과 시각 중 최신 (없으면 null). 태그 문제 수는 `tag.findMany({ select: { slug, name, _count: { select: { problems: true } } } })`.
13. **통계 조회 쿼리** (`$transaction` 배열 하나):
    - `attempt.groupBy({ by: ['problemId'], where: { userId, result: 'solved' }, _min: { createdAt: true }, _max: { createdAt: true }, orderBy: { problemId: 'asc' } })`
    - `problem.count({ where: { attempts: { some: { userId } } } })` → `attempted`
    - `problem.count()` → `totalProblems`
    - `tag.findMany(...)` (12번)
    - 그다음 `problem.findMany({ where: { id: { in: 푼문제ids } }, select: { id: true, platform: true, temperature: true, tags: { select: { tag: { select: { slug: true } } } } } })`
    - 계산은 순수 함수 `computeMyStats(input, { today, heatmapWeeks })` (`my-stats.calc.ts`) 에서. 서비스는 `stats(userId, query, now = new Date())` 로 시각을 받아 테스트에서 고정한다.
14. **에러**: 새 에러 없음. 쿼리 검증 실패는 전역 `ValidationPipe` 의 400, 비로그인은 401.

## API

| method | path | auth | query/body | response |
|---|---|---|---|---|
| GET | `/api/v1/users/me/problems` | `@ApiAuth()` | `MyProblemsQuery`: `page`, `size`, `status?`, `sort?` | `@ApiPaginatedResponse(MyProblemItemResponse)` |
| GET | `/api/v1/users/me/stats` | `@ApiAuth()` | `MyStatsQuery`: `heatmapWeeks?` | `@ApiSuccessResponse(MyStatsResponse)` |

둘 다 `@ApiBadRequestResponse({ description: '형식이 틀림 (error.details 에 항목별 메시지)', type: ErrorResponse })`. 401 은 `@ApiAuth()` 가 문서화한다. Swagger summary·description 은 JSDoc 으로 쓴다 (AGENTS.md).

### `MyProblemsQuery` (`dto/my-problems.query.ts`, `extends PageQuery`)

| 필드 | 타입 | 검증 | swagger |
|---|---|---|---|
| `status?` | `'solved' \| 'failed'` | `@IsOptional() @IsIn(MY_RECORD_STATUSES)` | `@ApiPropertyOptional({ enum: MY_RECORD_STATUSES, description: 'solved: 통과한 문제, failed: 시도했지만 통과 못 한 문제. 생략하면 둘 다' })` |
| `sort` | `'lastAttemptedAt' \| 'firstSolvedAt'` = `'lastAttemptedAt'` | `@IsOptional() @IsIn(MY_PROBLEM_SORTS)` | `@ApiPropertyOptional({ enum: MY_PROBLEM_SORTS, default: 'lastAttemptedAt', description: '최신이 먼저. firstSolvedAt 이면 못 푼 문제는 뒤로' })` |

`export const MY_RECORD_STATUSES = ['solved', 'failed'] as const; export const MY_PROBLEM_SORTS = ['lastAttemptedAt', 'firstSolvedAt'] as const;`

### `MyStatsQuery` (`dto/my-stats.query.ts`)

| 필드 | 타입 | 검증 | swagger |
|---|---|---|---|
| `heatmapWeeks` | `number` = 26 | `@IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(53)` | `@ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 53, default: 26, description: 'daily 에 담을 기간 (주)' })` |

### `MyProblemItemResponse` (`type/my-problem.response.type.ts`)

`extends ProblemListItemResponse` (`@/module/api/problems/type/problem.response.type.js`). 필드: `id, platform, externalId, title, url, temperature, tags` (상속) +

| 필드 | 타입 | swagger |
|---|---|---|
| `my` | `MyProblemStatusResponse` (항상 채움) | `@ApiProperty({ type: MyProblemStatusResponse, description: '내 풀이 상태 (이 목록에서는 항상 있음)' }) declare my: MyProblemStatusResponse;` — nullable 아님 |
| `record` | `MyProblemRecordSummaryResponse` | `@ApiProperty({ type: MyProblemRecordSummaryResponse })` |

`my` 는 기존 `toMyStatus(attempts, vote)`(`problem.mapper.ts`)로 만든다 → `status`(solved·failed), `attemptCount`, `lastAttemptedAt`, `myVote`.

### `MyProblemRecordSummaryResponse` (같은 파일)

| 필드 | 타입 | swagger |
|---|---|---|
| `firstAttemptedAt` | `DateResponse` | `@ApiProperty({ type: DateResponse, description: '첫 시도 시각' })` |
| `firstSolvedAt` | `DateResponse \| null` | `@ApiProperty({ type: DateResponse, nullable: true, description: '첫 통과 시각. 이 날짜(KST)가 "푼 날"이다. 통과가 없으면 null' })` |
| `lastSolvedAt` | `DateResponse \| null` | `@ApiProperty({ type: DateResponse, nullable: true, description: '마지막 통과 시각. 통과가 없으면 null' })` |
| `lastAttempt` | `AttemptResponse` | `@ApiProperty({ type: AttemptResponse, description: '대표 기록: 통과한 시도 중 최신, 없으면 최신 시도' })` |

정적 메서드: `MyProblemItemResponse.from(problem: ProblemWithTags, attempts: Pick<Attempt,'result'|'createdAt'>[] /* 최신순 */, vote: TemperatureVoteValue | null, agg: { firstAttemptedAt: Date; firstSolvedAt: Date | null; lastSolvedAt: Date | null }, lastAttempt: Attempt): MyProblemItemResponse` — `toListItem(problem, attempts, vote)` 결과에 `record` 를 붙인다 (`toAttempt` 재사용).

### `MyStatsResponse` (`type/my-stats.response.type.ts`)

| 필드 | 타입 | swagger |
|---|---|---|
| `today` | `string` | `@ApiProperty({ description: '집계 기준 오늘 (KST, YYYY-MM-DD)', example: '2026-12-07' })` |
| `solved` | `number` | `@ApiProperty({ type: 'integer', description: '푼 문제 수 (통과 시도가 있는 문제, 문제 기준)' })` |
| `attempted` | `number` | `@ApiProperty({ type: 'integer', description: '시도한 문제 수 (통과·실패 모두)' })` |
| `totalProblems` | `number` | `@ApiProperty({ type: 'integer', description: '서비스 전체 문제 수' })` |
| `byBand` | `TemperatureBandCountsResponse` | `@ApiProperty({ type: TemperatureBandCountsResponse })` |
| `byPlatform` | `PlatformCountsResponse` | `@ApiProperty({ type: PlatformCountsResponse })` |
| `score` | `number` | `@ApiProperty({ type: 'integer', description: '점수. 푼 문제마다 지금 온도 구간 점수(0~19°:1, 20~39°:2, 40~59°:3, 60~79°:5, 80°+:6)의 합' })` |
| `streak` | `number` | `@ApiProperty({ type: 'integer', description: '오늘(없으면 어제)까지 연속으로 푼 날 수 (KST, 첫 통과 기준)' })` |
| `activeDays` | `number` | `@ApiProperty({ type: 'integer', description: '푼 날 수 (첫 통과 날짜 기준)' })` |
| `weeklySolved` | `number` | `@ApiProperty({ type: 'integer', description: '최근 7일(오늘 포함) 동안 처음 푼 문제 수' })` |
| `temperature` | `MyTemperatureResponse \| null` | `@ApiProperty({ type: MyTemperatureResponse, nullable: true, description: '푼 문제 온도 평균. 푼 문제가 없으면 null' })` |
| `topics` | `TopicStatResponse[]` | `@ApiProperty({ type: [TopicStatResponse], description: '모든 태그, 이름순' })` |
| `monthly` | `MonthlyCountResponse[]` | `@ApiProperty({ type: [MonthlyCountResponse], description: '첫 통과 월별 문제 수, 오래된 달부터. 0인 달은 없음' })` |
| `daily` | `DailyCountResponse[]` | `@ApiProperty({ type: [DailyCountResponse], description: '최근 heatmapWeeks 주의 날짜별 처음 푼 문제 수, 날짜순. 0인 날은 없음' })` |

같은 파일의 하위 클래스 (모든 정수 필드 `type: 'integer'`):

- `TemperatureBandCountsResponse`: `'1'`, `'2'`, `'3'`, `'4'`, `'5'`: `number` — 각 `@ApiProperty({ type: 'integer', description: '0~19°' })` … `'80~100°'`. 클래스 설명 `@ApiSchema({ description: '온도 구간(20° 단위)별 푼 문제 수' })`. 생성 타입은 `{ "1": number; ...; "5": number }`.
- `PlatformCountsResponse`: `leetcode: number`, `programmers: number` (푼 문제 수).
- `MyTemperatureResponse`: `avg: number`, `recent: number`, `recentN: number` (`type: 'integer'`, `description: 'recent 에 쓴 문제 수 (최대 10)'`). `avg`·`recent` 는 `@ApiProperty({ description: '0~100, 소수', minimum: 0, maximum: 100 })`.
- `TopicStatResponse`: `tag: TagResponse` (`@/module/api/tags/type/tag.response.type.js`), `solved: number`, `unsolved: number`, `lastSolvedAt: DateResponse | null` (`type: DateResponse, nullable: true`).
- `MonthlyCountResponse`: `month: string` (`example: '2026-12'`, `description: 'YYYY-MM (KST)'`), `count: number`.
- `DailyCountResponse`: `date: string` (`example: '2026-12-07'`, `description: 'YYYY-MM-DD (KST)'`), `count: number`.

응답 클래스는 `computeMyStats` 결과를 그대로 쓴다 (계산 함수가 이 모양을 돌려준다). `lastSolvedAt` 은 `DateResponse.from(...)`.

## DB 변경

없음. 기존 인덱스 `attempt(user_id, problem_id, created_at)` 로 `where: { userId }` 의 `groupBy`·`findMany` 가 충분하다. `prisma/schema.prisma` 와 `prisma/migrations/` 를 건드리지 않는다.

## 작업 목록

| ID | 제목 | depends | branch | status |
|---|---|---|---|---|
| B1 | 내 풀이 기록 목록·통계 API, 점수 규칙 | - | feat/my-records | done |

### B1 — 내 풀이 기록 목록·통계 API, 점수 규칙

- owns:
  - `src/common/utils/kst-date.ts` (new), `src/common/utils/kst-date.spec.ts` (new)
  - `src/lib/problem/score.ts` (new), `src/lib/problem/score.spec.ts` (new)
  - `src/lib/problem/solve-days.ts` (new), `src/lib/problem/solve-days.spec.ts` (new)
  - `src/module/api/my-records/my-records.module.ts` (new)
  - `src/module/api/my-records/my-records.controller.ts` (new)
  - `src/module/api/my-records/my-records.service.ts` (new), `src/module/api/my-records/my-records.service.spec.ts` (new)
  - `src/module/api/my-records/my-stats.calc.ts` (new), `src/module/api/my-records/my-stats.calc.spec.ts` (new)
  - `src/module/api/my-records/dto/my-problems.query.ts` (new), `src/module/api/my-records/dto/my-problems.query.spec.ts` (new)
  - `src/module/api/my-records/dto/my-stats.query.ts` (new)
  - `src/module/api/my-records/type/my-problem.response.type.ts` (new)
  - `src/module/api/my-records/type/my-stats.response.type.ts` (new)
  - `src/module/api/api-v1.module.ts` (공유 — `imports` 에 한 줄)
  - `src/app/app.routes.ts` (공유 — import 한 줄 + `api` 그룹 `children` 에 한 항목)
- reads: `AGENTS.md`, `src/module/api/users/users.controller.ts`, `src/module/api/problems/my-problem.controller.ts`, `src/module/api/problems/problems.service.ts`, `src/module/api/problems/problems.service.spec.ts`, `src/module/api/problems/problem.mapper.ts`, `src/module/api/problems/type/problem.response.type.ts`, `src/module/api/problems/dto/problem-list.query.spec.ts`, `src/module/api/tags/tags.service.ts`, `src/module/cms/problems/temperature-audit/temperature-audit.service.ts`(groupBy·`_count` 타입 처리), `src/common/pagination/*`, `src/common/response/api-success-response.decorator.ts`, `src/common/type/date.response.type.ts`, `src/lib/problem/temperature.ts`, `src/lib/auth/decorators/*`
- steps:
  1. 워크트리에서 `git switch -c feat/my-records feat/temperature`. `node_modules` 가 없으면 메인 체크아웃에서 복제 (`cp -cR <메인>/node_modules node_modules`, 커밋 금지).
  2. `kst-date.ts`: 결정 사항 7·10 의 `kstDay`, `kstMonth`, `addDays`. `addDays` 는 `Date.UTC` 로 계산해 월·연 경계를 넘는다. spec: UTC 14:59 → 같은 날, 15:00 → 다음 날 (KST 자정 경계), 12/31 15:00Z → 다음 해 1/1, `addDays('2026-03-01', -1) === '2026-02-28'`, `kstMonth`.
  3. `score.ts`: 결정 사항 9 의 API 그대로. `TEMPERATURE_MIN/MAX` 를 `temperature.ts` 에서 가져와 자른다. spec: 경계값 0·19·20·39·40·59·60·79·80·100 → 구간 1·1·2·2·3·3·4·4·5·5, 범위 밖(-5, 130)·소수(19.6 → 20 → 2), `scoreOf([10, 90, 70]) === 1 + 6 + 5`, 빈 배열 0.
  4. `solve-days.ts`: 결정 사항 10. spec: 오늘 포함 3일 연속 → 3, 오늘 없고 어제부터 2일 → 2, 오늘·어제 모두 없음 → 0, 중간에 빈 날이면 거기서 끊김, 월 경계를 넘는 연속; `countInLastDays` 는 6일 전 포함·7일 전 제외, 미래 날짜 제외.
  5. DTO 두 개 (API 절 표대로). `my-problems.query.spec.ts`: 기본값 `sort='lastAttemptedAt'`, `status` 없음; `status=unsolved` 거부; `sort=title` 거부; `size=101` 거부 (`problem-list.query.spec.ts` 의 `parse` 방식).
  6. 응답 클래스 두 파일 (API 절 표대로). 모든 필드에 `@ApiProperty`, nullable 은 `nullable: true` + `type`.
  7. `my-stats.calc.ts`:
     ```ts
     export interface SolvedProblemInput { problemId: string; platform: Platform; temperature: number; tagSlugs: string[]; firstSolvedAt: Date; lastSolvedAt: Date }
     export interface MyStatsInput { solved: SolvedProblemInput[]; attempted: number; totalProblems: number; tags: { slug: string; name: string; problemCount: number }[] }
     export function computeMyStats(input: MyStatsInput, opts: { today: string; heatmapWeeks: number }): MyStatsResponse
     ```
     결정 사항 8·9·11·12 대로 계산 (`kstDay`, `bandOf`, `scoreOf`, `streakOf`, `countInLastDays` 사용). `topics` 는 입력 `tags` 순서를 유지 (서비스가 이름순으로 넘긴다). `recent` 는 `firstSolvedAt desc` 상위 10개.
  8. `my-records.service.ts` (`@Injectable`, `PrismaService` 주입):
     - `listProblems(userId, query: MyProblemsQuery): Promise<Paginated<MyProblemItemResponse>>` — 결정 사항 3·4·5. 빈 페이지면 문제 조회 없이 `Paginated.of([], query, total)`. 응답 순서는 메모리에서 정한 페이지 순서 (`findMany ... in` 결과 순서를 믿지 않는다). 대표 기록 id 는 요약 목록(최신순)에서 문제별 첫 `solved`, 없으면 첫 항목.
     - `stats(userId, query: MyStatsQuery, now = new Date()): Promise<MyStatsResponse>` — 결정 사항 13. `today = kstDay(now)`. 푼 문제가 없으면 두 번째 `problem.findMany` 를 부르지 않는다.
     - `groupBy` 의 `_count`·`_min`·`_max` 타입은 temperature-audit 처럼 좁혀 쓴다.
     - 클래스 주석: "한 사용자의 시도 문제 수만큼 메모리에서 계산한다. 문제가 수만 개가 되면 SQL 로 옮긴다."
  9. `my-records.controller.ts`:
     ```ts
     @ApiTags('users') @ApiAuth() @Controller('users/me')
     export class MyRecordsController {
       /** 내 풀이 기록 목록 \n\n @remarks 한 번이라도 시도한 문제를 문제당 1행으로 ... */
       @Get('problems') @ApiPaginatedResponse(MyProblemItemResponse) @ApiBadRequestResponse(...)
       listProblems(@Query() query: MyProblemsQuery, @CurrentUser() user: User)
       /** 내 풀이 통계 \n\n @remarks 날짜는 KST, "푼 날"은 문제별 첫 통과 날짜 ... 점수 규칙 ... */
       @Get('stats') @ApiSuccessResponse(MyStatsResponse) @ApiBadRequestResponse(...)
       stats(@Query() query: MyStatsQuery, @CurrentUser() user: User)
     }
     ```
     JSDoc 의 `@remarks` 에 결정 사항 8·9 의 정의(푼 날, streak, weeklySolved, 점수)를 짧게 적는다 — 프론트가 Swagger 로 본다.
  10. `my-records.module.ts`: `controllers: [MyRecordsController], providers: [MyRecordsService]`, 주석 `/** 내 풀이 기록·통계 (/api/v1/users/me/problems, /stats) */`.
  11. 공유 파일 두 곳 (최소 수정): `api-v1.module.ts` 의 `imports` 끝에 `MyRecordsModule`, `app.routes.ts` 의 `api` 그룹 `children` 끝에 `MyRecordsModule` (+ import 각 한 줄). 다른 줄은 바꾸지 않는다.
  12. `npm run format` 은 쓰지 말고(다른 파일까지 바뀐다) 새 파일만 `npx prettier --write <파일들>`.
  13. 커밋: `feat(my-records): 내 풀이 기록 목록·통계 API, 점수 규칙` + Co-Authored-By 줄. push 하지 않는다.
- tests (Vitest, Prisma 는 `vi.fn()` 목 — `problems.service.spec.ts` 의 `setup()` 방식):
  - `kst-date.spec.ts`, `score.spec.ts`, `solve-days.spec.ts`, `my-problems.query.spec.ts`: 위 단계에 적은 경우.
  - `my-stats.calc.spec.ts`: 푼 문제 0개 → `solved 0, score 0, streak 0, temperature null, monthly [], daily []`, topics 는 태그마다 `solved 0, unsolved = problemCount`; 푼 문제 여러 개 → `byBand`·`byPlatform`·`score`; KST 자정 경계(15:00Z 이후 풀이는 다음 날로 집계); `daily` 가 기간 밖 날짜를 빼고 0인 날 없이 오름차순; `monthly` 오름차순; `recent` 가 최근 10개만 쓰고 `recentN` 이 10 이하; 같은 태그 문제의 `lastSolvedAt` 이 최신값.
  - `my-records.service.spec.ts`:
    - `listProblems`: groupBy 결과 3문제(통과 2, 실패 1)로 `status=solved` → 2개, `failed` → 1개, total 맞음; `sort=lastAttemptedAt` 순서, `sort=firstSolvedAt` 에서 실패 문제가 뒤로; `page=2,size=1` 자르기; 대표 기록이 "통과 중 최신"(그 뒤에 실패 시도가 있어도)이고 통과 없으면 최신; `my.status`·`attemptCount`·`myVote`; 빈 결과면 `problem.findMany` 를 부르지 않음; `groupBy`·`findMany` 의 `where` 에 `userId` 가 들어감 (다른 사용자 기록이 섞이지 않음).
    - `stats`: `now` 를 고정해 `today` 가 KST 날짜; 푼 문제 없으면 두 번째 `problem.findMany` 안 부름; prisma 결과가 `computeMyStats` 입력으로 맞게 바뀜 (`tagSlugs`, `problemCount`).
- done-when:
  - `npm test` 통과 (새 spec 포함)
  - `npm run lint` 통과
  - `npx tsc --noEmit -p tsconfig.json` 에 새 에러 없음 (기존 2개: `src/common/pagination/paginated.spec.ts`, `test/app.e2e-spec.ts` 는 알려진 것)
  - `npm run build` (`nest build`, Swagger 플러그인이 JSDoc 을 옮김) 성공
  - DB 변경 없음 확인: `git diff --stat feat/temperature -- prisma/` 출력이 비어 있음 (스키마·마이그레이션을 건드리지 않았으므로 `prisma migrate diff` 는 필요 없음)
  - `git diff --stat feat/temperature` 에 owns 밖의 파일이 없음
  - 보고에: 새 operationId 두 개(`MyRecordsController_listProblems`, `MyRecordsController_stats`)와 응답 클래스 이름 목록

## 다른 기능과 겹치는 파일

| 파일 | 이 기능의 수정 | 겹칠 수 있는 기능 | 병합 방법 |
|---|---|---|---|
| `src/app/app.routes.ts` | import 한 줄, `api` 그룹 `children` 끝에 `MyRecordsModule` | 새 사용자 API 모듈을 추가하는 모든 기능 (ranking, board, onboarding 등) | 같은 배열 끝에 각자 한 항목씩 → 충돌 나면 두 항목을 모두 남긴다 |
| `src/module/api/api-v1.module.ts` | import 한 줄, `imports` 끝에 `MyRecordsModule` | 위와 같음 | 위와 같음 |
| `prisma/schema.prisma` | **수정 없음** | 모델을 추가하는 기능들 | 해당 없음 |

수정하지 않고 가져다 쓰는 파일 (다른 기능이 시그니처를 바꾸면 이 기능이 깨진다):

- `src/module/api/problems/problem.mapper.ts` — `toListItem`, `toMyStatus`, `toAttempt`, `ProblemWithTags`
- `src/module/api/problems/type/problem.response.type.ts` — `ProblemListItemResponse`, `MyProblemStatusResponse`, `AttemptResponse`
- `src/module/api/tags/type/tag.response.type.ts` — `TagResponse`
- `src/lib/problem/temperature.ts` — `TEMPERATURE_MIN`, `TEMPERATURE_MAX`

이 기능이 만들어 **ranking 이 가져다 쓸** 파일 (ranking 은 `feat/my-records` 에서 갈라진다. 바꿀 때는 이 계획의 결정 사항 9·10 을 같이 고친다): `src/lib/problem/score.ts`, `src/lib/problem/solve-days.ts`, `src/common/utils/kst-date.ts`.
