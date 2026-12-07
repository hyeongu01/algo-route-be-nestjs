# 랭킹·표시 이름 변경 (백엔드)

- plan: ranking
- branch: feat/ranking
- base-branch: feat/my-records
- frontend-plan: algo-route/docs/api-plans/ranking.md
- status: draft

## 목표

프론트 요청 BR-3(랭킹), BR-6(표시 이름 변경)을 구현한다 (`algo-route/docs/api-plans/user.backend-requests.md`).

- `GET /api/v1/rankings` — 점수 순 사용자 랭킹 (전체 / 최근 7일). 비로그인도 볼 수 있다.
- `GET /api/v1/rankings/me` — 로그인 사용자의 순위 한 줄 ("내 순위" 고정 행).
- `PATCH /api/v1/users/me` — 랭킹·게시판에 공개되는 표시 이름을 사용자가 바꾼다.

점수·"푼 날"·연속 일수 규칙은 `my-records`(BR-1·BR-2) 가 만든 `src/lib/problem/score.ts` 를 그대로 쓴다. 대시보드(BR-2)와 랭킹의 숫자가 어긋나지 않게 하는 게 핵심이다.

## 결정 사항

1. **점수·푼 문제 정의는 my-records 와 공유한다** (복제 금지).
   - 푼 문제 = 사용자·문제별 `result = 'solved'` 인 첫 시도 (첫 성공 시각 = 그 시도의 `createdAt` 최소값). 같은 문제를 여러 번 풀어도 1개.
   - 점수 = 푼 문제마다 `pointsFor(problem.temperature)` 의 합 (온도 구간 1..5 → 1·2·3·5·6점). **문제의 현재 온도**로 계산한다 (체감 투표로 온도가 바뀌면 점수도 바뀐다 — BR-2 대시보드와 동일).
   - 푼 날 = 첫 성공 시각의 KST(Asia/Seoul) 날짜. 연속 일수(streak) = 오늘 또는 어제로 끝나는, 첫 성공이 1개 이상인 연속 KST 날짜 수.
   - **가정**: `feat/my-records` 의 `src/lib/problem/score.ts` 가 다음과 비슷한 함수를 export 한다. 이름·시그니처는 실제 코드를 열어 맞춘다.
     - `pointsFor(temperature: number): number`
     - KST 날짜 문자열 함수 (예: `kstDate(date: Date): string` → `'YYYY-MM-DD'`)
     - 연속 일수 함수 (예: `streakOf(days: Iterable<string>, today: string): number`)
     - (있으면) "최근 7일" 범위 함수·상수
   - 위 함수 중 없는 것이 있으면 **score.ts 에 export 를 추가**한다 (기존 함수 동작은 바꾸지 않는다). my-records 서비스 안에 private 로 구현돼 있으면 score.ts 로 옮기지 말고, 같은 규칙으로 score.ts 에 새 함수를 추가한 뒤 보고에 적는다 (오케스트레이터가 my-records 쪽 중복을 정리).
2. **계산 방식: 요청마다 즉석 집계, 캐시 없음.** 데이터가 작다 (사용자·풀이 수십~수백).
   - 쿼리 2번 + 페이지 사용자 1번: `attempt.groupBy({ by: [userId, problemId], where: { result: 'solved' }, _min: { createdAt } })` → 나온 문제 id 로 `problem.findMany({ select: { id, platform, temperature } })` → 순위 계산은 TS 순수 함수 → 잘라낸 페이지의 사용자만 `user.findMany({ select: { id, name, picture } })`.
   - SQL 로 점수를 계산하지 않는다 (점수 규칙이 TS 의 `pointsFor` 한 곳에만 있어야 해서).
   - 재검토 기준 (이번 범위 아님): 성공 기록이 수만 건을 넘거나 응답이 느려지면 Redis 에 기간별 결과를 60초 캐시하거나 집계 테이블을 둔다. 이번에는 DB 변경·인덱스 추가 없음.
3. **기간 `period=all|weekly`** (기본 `all`).
   - `all`: 푼 문제가 1개 이상인 사용자. 정렬 기준 `score`, 다음 `solved`.
   - `weekly`: 최근 7일(KST 기준 오늘 포함 7개 날짜, `오늘-6일 ~ 오늘`)에 첫 성공이 1개 이상인 사용자. 정렬 기준 `weeklyScore`, 다음 `weeklySolved`. my-records 의 `weeklySolved` 정의가 다르면 그쪽을 따른다.
   - 푼 문제가 없는(그 기간에) 사용자는 랭킹에 나오지 않는다.
4. **동점 처리**: 경쟁 순위(1, 2, 2, 4). `rank` 는 (기준 점수, 기준 푼 수)가 같으면 같다. 같은 순위 안의 표시 순서는 `reachedAt` 오름차순(그 기간에 마지막으로 점수를 얻은 시각 = 기간 내 첫 성공 시각의 최대값. 먼저 도달한 사람이 위), 그다음 `user.id` 오름차순. 순위는 전체를 정렬한 뒤 매기고 페이지는 그다음에 자른다.
5. **내 순위는 별도 엔드포인트** `GET /rankings/me` (로그인 필수, `@ApiAuth()`).
   - 공용 응답 형식(`PaginatedSuccessResponse`)에 `me` 같은 최상위 필드를 더하려면 `ResponseInterceptor` 를 바꿔야 해서 하지 않는다. 프론트는 로그인했을 때만 이 엔드포인트를 한 번 더 부른다.
   - 응답 `MyRankingResponse { item: RankingItemResponse | null; rankedUsers: number }`. 그 기간에 푼 문제가 없으면 `item: null`.
   - 목록은 `@ApiOptionalAuth()` 이지만 로그인 여부로 응답이 달라지지 않는다 (요청자의 행 표시는 프론트가 `user.id` 로 비교). 그래도 AGENTS.md 규칙대로 선택 인증을 붙여 둔다 → 나중에 "나와 친구" 같은 필드를 붙일 때 그대로 쓸 수 있다. `@OptionalUser()` 파라미터는 지금은 받지 않는다.
6. **공개 범위**: 랭킹에 `user.id`, `name`, `picture` 만 나간다 (이메일 절대 안 나감). **랭킹 숨김 설정은 이번에 만들지 않는다** — 이름은 BR-6 으로 바꿀 수 있고, 숨김은 DB 컬럼이 필요해 다른 기능과 `schema.prisma` 충돌이 늘어난다. 후속 과제로 남긴다.
7. **표시 이름 규칙 (BR-6)**:
   - 앞뒤 공백 제거 후 2~20자 (JS `string.length` 기준. 한글 1자 = 1). 제어 문자(줄바꿈·탭 등) 금지. 가운데 공백은 허용.
   - **중복 허용** (유니크 아님). Google 이름은 원래 겹치고, 랭킹·게시판은 `user.id` 로 구분한다. 409 없음.
   - 이름은 가입할 때만 Google 프로필에서 채운다 (`OidcAccountLinker.signUp`). 이후 로그인에서 덮어쓰지 않으므로 바꾼 이름이 유지된다 (확인함, 수정 불필요).
   - 세션은 요청마다 DB 에서 사용자를 읽으므로(`session.auth.ts`) 바꾼 뒤 `GET /users/me` 에 바로 반영된다.
   - 사진 변경·삭제는 범위 밖.
8. **에러 코드**: 새 `errorCode` 없음. 검증 실패는 전역 `ValidationPipe` 의 400 (`error.details` 에 항목별 메시지), 비로그인은 401.
9. **users 모듈과의 충돌 최소화**: `onboarding` 기능이 `users.controller.ts`, `UserResponse` 를 고친다. 이 계획은 `users.controller.ts` 와 `user.response.type.ts` 를 **수정하지 않고**, 새 컨트롤러·서비스 파일(`user-profile.*`)을 만들어 `users.module.ts` 의 배열에만 한 줄씩 넣는다. `PATCH /users/me` 의 응답은 `UserResponse.fromUser(...)` 를 그대로 쓴다 (onboarding 이 `fromUser` 시그니처를 바꾸면 머지 때 `GET /users/me` 와 같은 방식으로 맞춘다).

## API

| 메서드 | 경로 | 인증 | 요청 | 응답 | 에러 |
|---|---|---|---|---|---|
| GET | `/api/v1/rankings` | `@ApiOptionalAuth()` | `RankingListQuery` (`period`, `page`, `size`) | `@ApiPaginatedResponse(RankingItemResponse)` | 400 (잘못된 period/page/size) |
| GET | `/api/v1/rankings/me` | `@ApiAuth()` | `RankingPeriodQuery` (`period`) | `@ApiSuccessResponse(MyRankingResponse)` | 400, 401 |
| PATCH | `/api/v1/users/me` | `@ApiAuth()` | `UpdateProfileBody` | `@ApiSuccessResponse(UserResponse)` | 400, 401 |

operationId (Nest 기본 `<Controller>_<method>`): `RankingsController_list`, `MyRankingController_me`, `UserProfileController_update`.

### 쿼리·바디 DTO

```ts
// src/module/api/rankings/dto/ranking.query.ts
export const RANKING_PERIODS = ['all', 'weekly'] as const;
export type RankingPeriod = (typeof RANKING_PERIODS)[number];

/** GET /rankings/me */
export class RankingPeriodQuery {
  // @ApiPropertyOptional({ enum: RANKING_PERIODS, enumName: 'RankingPeriod', default: 'all',
  //   description: 'all: 전체 점수, weekly: 최근 7일(KST, 오늘 포함) 점수' })
  // @IsOptional() @IsIn(RANKING_PERIODS)
  period: RankingPeriod = 'all';
}

/** GET /rankings — PageQuery(page 1~, size 1~100 기본 20) + period */
export class RankingListQuery extends PageQuery {
  // period 는 위와 같은 데코레이터 (클래스 두 개가 같은 필드를 가지므로 데코레이터를 그대로 복사)
  period: RankingPeriod = 'all';
}

// src/module/api/users/dto/update-profile.body.ts
export class UpdateProfileBody {
  // @ApiProperty({ minLength: 2, maxLength: 20, example: '알고리즘러',
  //   description: '표시 이름. 앞뒤 공백은 지운 뒤 2~20자. 다른 사용자와 같아도 된다' })
  // @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  // @IsString() @Length(2, 20) @Matches(/^[^\p{Cc}]*$/u, { message: 'name must not contain control characters' })
  name: string;
}
```

### 응답 클래스 (`src/module/api/rankings/type/ranking.response.type.ts`)

모든 필드 `@ApiProperty`. 숫자는 정수.

```ts
/** 랭킹에 공개되는 사용자 정보 (이메일 제외) */
export class RankingUserResponse {
  id: string;              // 사용자 id (ULID)
  name: string;            // 표시 이름
  picture: string | null;  // @ApiProperty({ type: String, nullable: true })
}

/** 랭킹 한 줄 */
export class RankingItemResponse {
  rank: number;            // 1부터. 동점이면 같은 값 (1, 2, 2, 4)
  user: RankingUserResponse;   // @ApiProperty({ type: RankingUserResponse })
  solved: number;          // 전체 푼 문제 수 (문제 기준)
  score: number;           // 전체 점수
  weeklySolved: number;    // 최근 7일 푼 문제 수
  weeklyScore: number;     // 최근 7일 점수 (period=weekly 의 정렬 기준)
  streak: number;          // 연속 일수 (오늘 또는 어제까지)
  platforms: Platform[];   // @ApiProperty({ enum: Platform, enumName: 'Platform', isArray: true })
                           // 푼 문제가 있는 플랫폼, enum 선언 순서 (leetcode 가 programmers 보다 뒤면 그 순서대로)

  static from(entry: RankingEntry, user: RankingUserResponse): RankingItemResponse;
}

/** GET /rankings/me */
export class MyRankingResponse {
  item: RankingItemResponse | null;  // @ApiProperty({ type: RankingItemResponse, nullable: true,
                                     //   description: '그 기간에 푼 문제가 없으면 null (순위 없음)' })
  rankedUsers: number;               // 그 기간 랭킹에 오른 전체 사용자 수 ("n명 중 k위")
}
```

`RankingEntry` 는 계산 결과(사용자 정보 없음)의 내부 타입: `{ userId, rank, solved, score, weeklySolved, weeklyScore, streak, platforms, reachedAt: Date }`.

`PATCH /users/me` 응답은 기존 `UserResponse` (`src/module/api/users/type/user.response.type.ts`) 그대로.

## DB 변경

없음. (마이그레이션·`schema.prisma` 수정 없음. `prisma generate` 도 필요 없다.)

## 작업 목록

| ID | 제목 | depends | branch | status |
|---|---|---|---|---|
| B1 | 랭킹 API + 표시 이름 변경 | - | feat/ranking | todo |

### B1 — 랭킹 API + 표시 이름 변경

- owns:
  - `src/module/api/rankings/rankings.module.ts` (new)
  - `src/module/api/rankings/rankings.controller.ts` (new) — `RankingsController` (`GET /rankings`, `@ApiOptionalAuth()`) 와 `MyRankingController` (`GET /rankings/me`, `@ApiAuth()`) 두 클래스. 파일을 나누고 싶으면 `my-ranking.controller.ts` (new) 로 나눠도 된다.
  - `src/module/api/rankings/rankings.service.ts` (new)
  - `src/module/api/rankings/rankings.service.spec.ts` (new)
  - `src/module/api/rankings/ranking.calc.ts` (new) — 순수 계산 함수
  - `src/module/api/rankings/ranking.calc.spec.ts` (new)
  - `src/module/api/rankings/dto/ranking.query.ts` (new)
  - `src/module/api/rankings/type/ranking.response.type.ts` (new)
  - `src/module/api/users/user-profile.controller.ts` (new) — `UserProfileController` (`PATCH /users/me`)
  - `src/module/api/users/user-profile.service.ts` (new)
  - `src/module/api/users/user-profile.service.spec.ts` (new)
  - `src/module/api/users/dto/update-profile.body.ts` (new)
  - `src/module/api/users/dto/update-profile.body.spec.ts` (new)
  - `src/module/api/users/users.module.ts` (공유 — `controllers`·`providers` 배열에 한 항목씩만 추가)
  - `src/module/api/api-v1.module.ts` (공유 — import 1줄 + `imports` 배열 1항목)
  - `src/app/app.routes.ts` (공유 — import 1줄 + api v1 `children` 배열 1항목)
  - `src/lib/problem/score.ts` (조건부 — 결정 사항 1 의 함수가 없을 때만 export 추가)
- reads: `AGENTS.md`, `src/lib/problem/score.ts`, `src/lib/problem/temperature.ts`, my-records 모듈(이름은 `feat/my-records` 에서 `git log --stat -3` 로 확인 — 통계 서비스가 score.ts 를 어떻게 부르는지), `src/module/api/problems/{problems.controller.ts,my-problem.controller.ts,problems.module.ts,problems.service.spec.ts}`, `src/module/api/problems/dto/create-attempt.body.ts`(trim Transform 패턴), `src/module/api/users/*`, `src/common/pagination/*`, `src/common/response/api-success-response.decorator.ts`, `src/common/response/api-response.type.ts`, `src/lib/auth/decorators/*`, `prisma/schema.prisma` (Attempt, Problem, User)
- steps:
  1. 시작 확인: `git log --oneline -1` 이 `feat/my-records` 의 최신 커밋인지, `src/lib/problem/score.ts` 의 export 이름을 확인한다. 결정 사항 1 의 가정과 다르면 실제 이름을 쓴다. 없는 함수만 score.ts 에 추가.
  2. `ranking.calc.ts`:
     - 입력 타입 `FirstSolve = { userId: string; problemId: string; platform: Platform; temperature: number; solvedAt: Date }` (사용자·문제별 첫 성공 1건).
     - `buildRanking(solves: FirstSolve[], period: RankingPeriod, now: Date): RankingEntry[]`:
       - 사용자별로 묶어 `solved`, `score`(합 `pointsFor`), `weeklySolved`·`weeklyScore`(KST 날짜가 `오늘-6 ~ 오늘`), `streak`(score.ts 함수에 KST 날짜 집합과 오늘 날짜), `platforms`(enum 순서, 중복 제거) 계산.
       - 기간 필터: `all` 은 `solved ≥ 1`, `weekly` 는 `weeklySolved ≥ 1`.
       - `reachedAt` = 기간 안 첫 성공 시각 중 최대값.
       - 정렬: (기준 점수 desc, 기준 푼 수 desc, `reachedAt` asc, `userId` asc). 기준은 결정 사항 3.
       - `rank`: 앞 항목과 (기준 점수, 기준 푼 수)가 같으면 같은 rank, 아니면 `index + 1`.
     - KST "오늘"은 `now` 인자로 받는다 (테스트에서 시각 고정).
  3. `rankings.service.ts` (`RankingsService`, `PrismaService` 주입):
     - private `entries(period, now = new Date())`: `prisma.attempt.groupBy({ by: ['userId', 'problemId'], where: { result: 'solved' }, _min: { createdAt: true } })` → 문제 id 목록으로 `prisma.problem.findMany({ where: { id: { in } }, select: { id: true, platform: true, temperature: true } })` → `FirstSolve[]` → `buildRanking`.
     - `list(query: RankingListQuery): Promise<Paginated<RankingItemResponse>>`: `entries` 를 `query.skip`/`query.take` 로 자르고, 그 사용자들만 `prisma.user.findMany({ where: { id: { in } }, select: { id: true, name: true, picture: true } })`, 순서 유지해 `RankingItemResponse.from`. `Paginated.of(items, query, entries.length)`. (사용자가 그 사이 삭제돼 없으면 그 행은 건너뛴다.)
     - `me(userId: string, period): Promise<MyRankingResponse>`: 같은 `entries` 에서 내 항목을 찾는다. 없으면 `{ item: null, rankedUsers }`. 있으면 내 `name`, `picture` 를 붙인다 (컨트롤러가 넘긴 `User` 를 쓰면 추가 쿼리 없음 — 시그니처를 `me(user: User, period)` 로 해도 된다).
  4. `dto/ranking.query.ts`, `type/ranking.response.type.ts`: 위 "API" 절 그대로. `Platform` 은 `@/lib/prisma/generated/enums.js`.
  5. `rankings.controller.ts`:
     - `@ApiTags('rankings') @ApiOptionalAuth() @Controller('rankings') RankingsController` — `@Get() list(@Query() query: RankingListQuery)`, `@ApiPaginatedResponse(RankingItemResponse)`, `@ApiBadRequestResponse({ type: ErrorResponse })`. JSDoc: summary `랭킹`, `@remarks` 에 점수 규칙(온도 구간별 1·2·3·5·6점, 문제의 현재 온도 기준), 기간 정의, 동점 규칙, "로그인하지 않아도 된다".
     - `@ApiTags('rankings') @ApiAuth() @Controller('rankings') MyRankingController` — `@Get('me') me(@Query() query: RankingPeriodQuery, @CurrentUser() user: User)`, `@ApiSuccessResponse(MyRankingResponse)`, 400 문서화. JSDoc: summary `내 순위`, remarks "그 기간에 푼 문제가 없으면 item 이 null".
     - `rankings.module.ts`: controllers 두 개, providers `RankingsService`. `/** 랭킹 (/api/v1/rankings) */`.
  6. 등록: `api-v1.module.ts` 의 `imports` 와 `app.routes.ts` 의 api v1 `children` 에 `RankingsModule` 을 추가 (둘 다 넣어야 prefix 가 붙는다).
  7. 표시 이름:
     - `dto/update-profile.body.ts`: 위 DTO.
     - `user-profile.service.ts` (`UserProfileService`): `update(userId: string, body: UpdateProfileBody): Promise<User>` → `prisma.user.update({ where: { id: userId }, data: { name: body.name } })`.
     - `user-profile.controller.ts`: `@ApiTags('users') @ApiAuth() @Controller('users') UserProfileController` — `@Patch('me') update(@Body() body: UpdateProfileBody, @CurrentUser() user: User): Promise<UserResponse>` → `UserResponse.fromUser(await service.update(user.id, body))`. `@ApiSuccessResponse(UserResponse)`, `@ApiBadRequestResponse({ description: '형식이 틀림 (error.details 에 항목별 메시지)', type: ErrorResponse })`. JSDoc: summary `표시 이름 변경`, remarks "랭킹·게시판에 공개되는 이름. 앞뒤 공백을 지운 뒤 2~20자, 다른 사용자와 같아도 된다".
     - `users.module.ts`: `controllers: [ApiUsersController, UserProfileController]`, `providers: [UserProfileService]` (onboarding 이 같은 배열에 추가하므로 한 항목만 덧붙인다). `users.controller.ts`, `user.response.type.ts` 는 건드리지 않는다.
  8. Swagger 확인(선택): `npx nest build` 가 되면 JSDoc 이 summary·description 으로 옮겨졌는지 빌드 결과를 grep 해 본다. 앱 실행은 DB·Redis 가 필요하므로 하지 않는다.
- tests (Vitest, Prisma 는 `vi.fn()` 목):
  - `ranking.calc.spec.ts`:
    - 점수 = `pointsFor` 합 (온도 10°, 50°, 90° 문제 → 1+3+6), 같은 문제는 입력에서 이미 1건이므로 1번만 셈.
    - 기간 경계 (KST): `now = 2026-12-07T15:30:00Z` (KST 12-08 00:30) 일 때 KST 12-02 00:00 직후 성공은 weekly 포함, KST 12-01 23:59 성공은 제외.
    - `weekly` 는 최근 7일에 푼 게 없는 사용자를 뺀다, `all` 은 빼지 않는다.
    - 동점: 점수·푼 수 같은 두 사용자 → 같은 rank, `reachedAt` 이른 쪽이 먼저, 다음 사용자는 rank 3.
    - streak: 오늘·어제·그제 → 3, 어제·그제 → 2, 그제만 → 0 (score.ts 함수를 그대로 쓰므로 한 케이스만 확인해도 된다).
    - platforms: 두 플랫폼을 푼 사용자 → enum 순서 2개.
  - `rankings.service.spec.ts`:
    - `list`: groupBy 결과 3명, `size=2, page=2` → 3위 1명, `pagination.total = 3`, `user.findMany` 가 그 페이지 id 만으로 불림, 응답에 email 없음.
    - `me`: 랭킹에 있으면 rank·rankedUsers, 없으면 `item: null`.
    - groupBy 호출 인자가 `where: { result: 'solved' }`, `_min: { createdAt: true }` 인지.
  - `update-profile.body.spec.ts` (`plainToInstance` + `validateSync`, `paginated.spec.ts` 참고): `'  김코딩  '` → `'김코딩'` 통과, 20자 한글 통과, `'a'`·`'   a  '`·21자·`''`·숫자·`'a\nb'` 거부.
  - `user-profile.service.spec.ts`: `prisma.user.update` 를 `{ where: { id }, data: { name } }` 로 부른다.
- done-when:
  - `npm test` 통과 (새 테스트 포함)
  - `npm run lint` 통과
  - `npx tsc --noEmit -p tsconfig.json` 에 새 에러 없음 (기존 2건 `src/common/pagination/paginated.spec.ts`, `test/app.e2e-spec.ts` 는 알려진 것)
  - `src/module/api/users/users.controller.ts`, `src/module/api/users/type/user.response.type.ts`, `prisma/schema.prisma` 변경 없음 (`git diff --stat feat/my-records` 로 확인)
  - 응답 클래스 어디에도 `email` 이 없음 (`RankingUserResponse` 는 id·name·picture 만)
  - 커밋 메시지 `feat(ranking): 랭킹 API, 표시 이름 변경`

## 다른 기능과 겹치는 파일

| 파일 | 이 계획의 변경 | 겹칠 수 있는 기능 | 머지 방법 |
|---|---|---|---|
| `src/app/app.routes.ts` | `RankingsModule` import 1줄, api v1 `children` 에 1항목 | my-records, onboarding, 게시판 등 새 모듈 추가 | 양쪽 import·배열 항목을 모두 유지 |
| `src/module/api/api-v1.module.ts` | `RankingsModule` import 1줄, `imports` 에 1항목 | 위와 같음 | 양쪽 유지 |
| `src/module/api/users/users.module.ts` | `controllers` 에 `UserProfileController`, `providers` 에 `UserProfileService` (배열이 없으면 새로 만듦) + import 2줄 | onboarding (preferences·onboarding 컨트롤러/서비스 추가 가능) | 양쪽 항목 유지 |
| `src/lib/problem/score.ts` | (조건부) 필요한 함수 export 추가만 | my-records (원 작성자) | 기존 함수 유지, 추가분만 반영 |
| `src/module/api/users/type/user.response.type.ts` | **수정 안 함**. `UserResponse.fromUser` 를 호출만 함 | onboarding (`onboarding` 필드 추가) | onboarding 이 `fromUser` 시그니처를 바꾸면 `user-profile.controller.ts` 의 호출을 `GET /users/me` 와 같게 맞춘다 |
| `src/module/api/users/users.controller.ts` | **수정 안 함** (PATCH 는 새 `UserProfileController`) | onboarding | 충돌 없음 |
| `prisma/schema.prisma` | 수정 안 함 | - | - |
