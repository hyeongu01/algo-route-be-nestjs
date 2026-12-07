# 온보딩 초기 온도·사용자 설정 저장 (백엔드)

- plan: onboarding
- branch: feat/onboarding
- base-branch: feat/temperature
- frontend-plan: algo-route/docs/api-plans/onboarding.md
- status: draft

## 목표

프론트가 브라우저(localStorage)에만 두던 두 가지를 계정에 저장한다. 다른 기기에서 로그인하거나 다시 로그인해도 같은 값이 나온다.

- **BR-4 온보딩 초기 온도**: "쉬워요 / 쉽지 않아요" 답변을 받아 서버가 초기 온도(0~100)를 추정해 저장한다. 질문할 문제(probe)도 서버가 골라준다.
- **BR-7 사용자 설정**: 추천 대상 플랫폼(`platforms`)과 기본 언어(`defaultLanguage`). 테마·에디터 크기는 기기 설정이라 대상이 아니다.

요청 원문: `algo-route/docs/api-plans/user.backend-requests.md` BR-4, BR-7. 요청서의 맵기(1~5)는 온도(0~100 정수)로 바뀌었다.

## 결정 사항

1. **초기 온도는 서버가 계산한다.** 프론트 `src/lib/initial-temperature.ts` 의 `estimateTemperature` 를 그대로 옮긴다 (아래 규칙). 클라이언트가 보낸 온도를 저장하지 않는 이유: 기기·버전마다 결과가 달라지지 않게 하고, 답변의 문제 온도도 **DB 의 현재 온도**로 쓴다 (요청 본문에는 온도를 받지 않는다).
   - 규칙: 답변이 없으면 30. 컷오프 c 를 0, 10, …, 100 (간격 `CUTOFF_STEP = 10`, 프론트 `TEMP_STEP` 과 같음) 으로 바꿔가며 `easy !== (temperature <= c)` 인 답 수(miss)를 센다. miss 가 최소인 c 들의 평균을 `Math.round` 하고 10~90 으로 자른다.
   - `CUTOFF_STEP` 은 `TEMPERATURE_STEP`(체감 투표 폭)과 값은 같지만 따로 둔다 (투표 폭이 바뀌어도 추정 결과가 바뀌지 않게).
2. **probes 엔드포인트를 둔다** (`GET /api/v1/onboarding/probes`, 공개). 프론트가 `GET /problems` 를 구간마다 여러 번 부르지 않게 하고, 고르는 규칙을 한 곳에 둔다. 규칙은 프론트 `pickProbes()` 와 같다:
   - 구간 `[0,19] [20,39] [40,59] [60,79] [80,100]` 순서로, 구간마다 최대 2개.
   - 구간 안에서 플랫폼별 첫 문제를 `leetcode`, `programmers` 순으로 하나씩 고르고, 2개가 안 되면 남은 문제(같은 정렬 순서)로 채운다.
   - 정렬은 `platform asc, externalId asc` (프론트의 `"platform:externalId"` 문자열 정렬과 같은 결과). 같은 데이터면 항상 같은 결과 → 프론트가 캐시한다.
   - 응답은 기존 `ProblemListItemResponse[]` (`my` 는 항상 null). 매퍼 `toListItem(problem, null)` 을 재사용한다.
3. **`UserResponse`(`GET /users/me`)는 바꾸지 않는다.** 대신 `GET /api/v1/users/me/settings` 하나로 온보딩 결과와 설정을 함께 준다. 이유: `ranking` 기능이 같은 users 모듈·`UserResponse` 를 고치고 있어 충돌을 피하고, `/users/me` 는 세션 확인용으로 자주 불리므로 가볍게 둔다. 프론트는 로그인 직후 한 번만 부른다.
   - `ApiSuccessResponse` 가 `data: null` 을 표현하지 못하므로 "온보딩 안 함"은 `UserSettingsResponse.onboarding = null` 로 나타낸다.
4. **저장 테이블은 `User` 컬럼이 아니라 1:1 테이블 두 개** (`user_onboarding`, `user_preference`). `User` 에 컬럼을 더하면 `user.response.type.spec.ts`(`satisfies User`)와 다른 기능의 `User` 수정이 충돌한다. `User` 에는 관계 필드 두 줄만 더한다.
5. **답변 저장 형식**: `user_onboarding.answers` (jsonb) 에 답한 시점의 스냅샷 `{ problemId, platform, externalId, temperature, easy }[]`. 문제 온도가 나중에 바뀌거나 문제가 지워져도 당시 결과를 설명할 수 있다. FK 가 아니므로 문제 삭제를 막지 않는다.
6. **모르는 문제는 버린다 (400 아님).** 프론트가 예전 localStorage 결과(목업 카탈로그로 답한 것)를 처음 로그인할 때 한 번 올리기 때문이다. 같은 문제가 여러 번 오면 마지막 답만 쓴다. 남은 답이 0개면 `400` `errorCode: onboarding_no_known_problems`.
7. **다시 하기 = PUT 덮어쓰기.** `DELETE /users/me/onboarding` 도 두지만(요청서 BR-4) 멱등이며 없으면 그냥 204.
8. **설정은 PATCH (부분 수정, upsert).** 필드를 생략하면 그대로, `defaultLanguage: null` 은 "지정 안 함". 행이 없으면 기본값(`platforms` 전부, `defaultLanguage` null)을 돌려주고 `updatedAt: null` 로 "저장한 적 없음"을 알린다 — 프론트가 이걸 보고 localStorage 값을 한 번 올린다.
9. **언어 enum**: 백엔드 `Language { java python cpp javascript }` 와 프론트 `Lang` 이 정확히 같다. 플랫폼도 `Platform { programmers leetcode }` 그대로. Swagger 에서는 기존처럼 `enumName: 'Language'`, `enumName: 'Platform'` 으로 같은 스키마를 재사용한다.
10. **모듈**: 새 기능 모듈 `OnboardingModule` (`src/module/api/onboarding/`). `users/me/...` 경로도 이 모듈의 컨트롤러에 둔다 (users 모듈은 건드리지 않는다. 경로가 겹치지 않으므로 Nest 에서 문제없다).

## API

모두 `/api/v1` 아래. 응답은 공용 래퍼(`{ statusCode, timestamp, message, data }`).

| 메서드 | 경로 | 인증 | 요청 | 응답 `data` | 에러 |
|---|---|---|---|---|---|
| GET | `/onboarding/probes` | `@Public()` | - | `ProblemListItemResponse[]` (최대 10개, 구간·쉬운 순) | - |
| GET | `/users/me/settings` | `@ApiAuth()` | - | `UserSettingsResponse` | 401 |
| PUT | `/users/me/onboarding` | `@ApiAuth()` | `OnboardingBody` | `OnboardingResponse` | 400 (검증 / `onboarding_no_known_problems`), 401 |
| DELETE | `/users/me/onboarding` | `@ApiAuth()` | - | 204 (본문 없음) | 401 |
| PATCH | `/users/me/preferences` | `@ApiAuth()` | `UpdatePreferencesBody` | `PreferencesResponse` | 400, 401 |

Swagger 문서화: 정상은 `@ApiSuccessResponse(타입)` (probes 는 `{ isArray: true }`), DELETE 는 `@HttpCode(204)` + `@ApiNoContentResponse()`, 400 은 `@ApiBadRequestResponse({ description, type: ErrorResponse })`. summary·description 은 메서드 위 JSDoc.

### 요청 DTO (`src/module/api/onboarding/dto/`)

```ts
// onboarding.body.ts
export class OnboardingAnswerBody {
  @ApiProperty({ enum: Platform, enumName: 'Platform' }) @IsEnum(Platform)
  platform: Platform;
  @ApiProperty({ description: '플랫폼의 문제 식별자', example: 'move-zeroes' })
  @IsString() @IsNotEmpty() @MaxLength(200)
  externalId: string;
  @ApiProperty({ description: 'true: 쉬워요, false: 쉽지 않아요' }) @IsBoolean()
  easy: boolean;
}
export class OnboardingBody {
  @ApiProperty({ type: [OnboardingAnswerBody], minItems: 1, maxItems: 20,
    description: '같은 문제가 여러 번 오면 마지막 답을 쓴다. 없는 문제는 무시한다' })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20)
  @ValidateNested({ each: true }) @Type(() => OnboardingAnswerBody)
  answers: OnboardingAnswerBody[];
}

// update-preferences.body.ts
export class UpdatePreferencesBody {
  @ApiProperty({ enum: Platform, enumName: 'Platform', isArray: true, required: false, minItems: 1,
    description: '추천 대상 플랫폼. 1개 이상, 중복 불가. 생략하면 그대로' })
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayUnique() @IsEnum(Platform, { each: true })
  platforms?: Platform[];
  @ApiProperty({ enum: Language, enumName: 'Language', required: false, nullable: true,
    description: '풀이 화면 기본 언어. null 이면 지정 안 함, 생략하면 그대로' })
  @IsOptional() @IsEnum(Language)
  defaultLanguage?: Language | null;
}
```
`@IsOptional()` 은 null·undefined 모두 검증을 건너뛴다 → 서비스에서 `!== undefined` 로 "생략"과 "null"을 구분한다. `platforms: null` 은 `@IsOptional` 때문에 통과하므로 서비스에서 `null` 이면 생략으로 취급한다.

### 응답 타입 (`src/module/api/onboarding/type/user-settings.response.type.ts`, 한 파일)

```ts
export class OnboardingAnswerResponse {
  @ApiProperty({ enum: Platform, enumName: 'Platform' }) platform: Platform;
  @ApiProperty({ example: 'move-zeroes' }) externalId: string;
  @ApiProperty({ description: '답한 시점의 문제 온도 0~100', type: 'integer', minimum: 0, maximum: 100 })
  temperature: number;
  @ApiProperty({ description: 'true: 쉬워요' }) easy: boolean;
}
export class OnboardingResponse {
  @ApiProperty({ description: '추정한 초기 온도 (10~90 정수)', type: 'integer', minimum: 10, maximum: 90 })
  temperature: number;
  @ApiProperty({ type: [OnboardingAnswerResponse], description: '추정에 쓴 답변 (보낸 순서, 없는 문제 제외)' })
  answers: OnboardingAnswerResponse[];
  @ApiProperty({ type: DateResponse, description: '마지막으로 온보딩을 마친 시각' })
  completedAt: DateResponse;
  static from(row: UserOnboarding): OnboardingResponse; // answers jsonb 를 타입 가드로 읽고, 모양이 틀린 항목은 버린다
}
export class PreferencesResponse {
  @ApiProperty({ enum: Platform, enumName: 'Platform', isArray: true, description: '추천 대상 플랫폼. 저장 전이면 전부' })
  platforms: Platform[];
  @ApiProperty({ enum: Language, enumName: 'Language', nullable: true, description: '기본 언어. 지정 안 했으면 null' })
  defaultLanguage: Language | null;
  @ApiProperty({ type: DateResponse, nullable: true, description: '마지막 저장 시각. 한 번도 저장하지 않았으면 null (기본값)' })
  updatedAt: DateResponse | null;
  static from(row: UserPreference | null): PreferencesResponse; // null → 기본값
}
export class UserSettingsResponse {
  @ApiProperty({ type: OnboardingResponse, nullable: true, description: '온보딩을 안 했으면 null' })
  onboarding: OnboardingResponse | null;
  @ApiProperty({ type: PreferencesResponse }) preferences: PreferencesResponse;
}
```

프론트가 쓸 Swagger 스키마 이름: `UserSettingsResponse`, `OnboardingResponse`, `OnboardingAnswerResponse`, `PreferencesResponse`, `OnboardingBody`, `OnboardingAnswerBody`, `UpdatePreferencesBody`, (기존) `ProblemListItemResponse`, `Platform`, `Language`, `DateResponse`.

## DB 변경

`prisma/schema.prisma`:

```prisma
model User {
  ...
  temperatureVotes TemperatureVote[]
+ onboarding       UserOnboarding?
+ preference       UserPreference?
  ...
}

+/// 온보딩 결과 (초기 온도). 사용자당 하나, 다시 하면 덮어쓴다
+model UserOnboarding {
+  userId      String   @id @map("user_id") @db.Char(26)
+  /// 추정한 초기 온도 0~100 (DB CHECK). 실제 값은 10~90
+  temperature Int      @db.SmallInt
+  /// 답변 스냅샷 [{ problemId, platform, externalId, temperature, easy }]. temperature 는 답한 시점의 문제 온도
+  answers     Json
+  completedAt DateTime @default(now()) @map("completed_at")
+
+  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
+
+  @@map("user_onboarding")
+}
+
+/// 기기 간 동기화하는 사용자 설정. 행이 없으면 기본값 (플랫폼 전부, 언어 없음)
+model UserPreference {
+  userId          String     @id @map("user_id") @db.Char(26)
+  /// 추천 대상 플랫폼. 1개 이상 (DB CHECK)
+  platforms       Platform[]
+  defaultLanguage Language?  @map("default_language")
+  updatedAt       DateTime   @updatedAt @map("updated_at")
+
+  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
+
+  @@map("user_preference")
+}
```
두 모델은 파일 **맨 끝**에 붙인다 (다른 기능도 끝에 붙이므로 머지할 때 블록 단위로 합친다).

마이그레이션: `prisma/migrations/20261207140000_user_onboarding_preference/migration.sql`
- `migrate diff` 출력(CREATE TABLE 2개 + FK 2개)을 그대로 쓰고, 끝에 손으로 CHECK 두 개를 붙인다 (Prisma 가 CHECK 를 표현하지 못함 — 기존 `problem_temperature_check` 와 같은 방식):
  ```sql
  -- 수동: Prisma 스키마로 표현할 수 없는 제약
  ALTER TABLE "user_onboarding" ADD CONSTRAINT "user_onboarding_temperature_check" CHECK ("temperature" BETWEEN 0 AND 100);
  ALTER TABLE "user_preference" ADD CONSTRAINT "user_preference_platforms_check" CHECK (cardinality("platforms") >= 1);
  ```
- 다른 기능의 마이그레이션 폴더와 타임스탬프가 같으면 통합할 때 뒤쪽을 1분 늦춘다 (내용은 서로 독립).

## 작업 목록

| ID | 제목 | depends | branch | status |
|---|---|---|---|---|
| B1 | 온보딩·설정 저장 API (스키마·마이그레이션·모듈·테스트) | - | feat/onboarding | todo |

### B1 — 온보딩·설정 저장 API

- owns:
  - `prisma/schema.prisma` (공유 — `User` 관계 2줄 + 끝에 모델 2개만)
  - `prisma/migrations/20261207140000_user_onboarding_preference/migration.sql` (new)
  - `src/lib/problem/initial-temperature.ts` (new) — `estimateTemperature(answers: { temperature: number; easy: boolean }[]): number`, `CUTOFF_STEP`, `ESTIMATE_MIN = 10`, `ESTIMATE_MAX = 90`
  - `src/lib/problem/initial-temperature.spec.ts` (new)
  - `src/module/api/onboarding/onboarding.module.ts` (new) — controllers 2개, provider `OnboardingService`
  - `src/module/api/onboarding/onboarding.controller.ts` (new) — `@ApiTags('onboarding') @Public() @Controller('onboarding')`, `GET probes`
  - `src/module/api/onboarding/my-settings.controller.ts` (new) — `@ApiTags('users') @ApiAuth() @Controller('users/me')`, `GET settings`, `PUT onboarding`, `DELETE onboarding`, `PATCH preferences`
  - `src/module/api/onboarding/onboarding.service.ts` (new) — `probes()`, `settings(userId)`, `saveOnboarding(userId, body)`, `deleteOnboarding(userId)`, `updatePreferences(userId, body)`
  - `src/module/api/onboarding/onboarding.service.spec.ts` (new)
  - `src/module/api/onboarding/dto/onboarding.body.ts` (new), `dto/update-preferences.body.ts` (new), `dto/onboarding.body.spec.ts` (new), `dto/update-preferences.body.spec.ts` (new)
  - `src/module/api/onboarding/type/user-settings.response.type.ts` (new), `type/user-settings.response.type.spec.ts` (new)
  - `src/module/api/api-v1.module.ts` (공유 — import 1줄 + `imports` 배열 1개)
  - `src/app/app.routes.ts` (공유 — import 1줄 + api v1 `children` 배열 1개)
- reads: `AGENTS.md`, `src/module/api/problems/` (컨트롤러·서비스·매퍼·DTO·spec 패턴, `toListItem`, `TAGS` include 모양), `src/module/api/users/`, `src/lib/problem/temperature.ts`, `src/common/response/` (`ApiSuccessResponse`, `ErrorResponse`), `src/common/type/date.response.type.ts`, `src/lib/auth/decorators/`, `prisma/migrations/20261207130000_problem_temperature/migration.sql` (CHECK 작성 예), 프론트 원본 `/Users/choihw/Desktop/projects/algo-route/src/lib/initial-temperature.ts` 와 `/Users/choihw/Desktop/projects/algo-route/src/app/(flow)/onboarding/page.tsx` (`pickProbes`)
- steps:
  1. `git switch -c feat/onboarding feat/temperature` (워크트리). 워크트리 밖 임시 경로에 **변경 전 스키마 사본**을 만든다 (예: `cp prisma/schema.prisma "$TMPDIR/schema.before.prisma"`).
  2. `prisma/schema.prisma` 를 위 "DB 변경" 대로 고친다. `npx prisma generate --config prisma7.config.ts`.
  3. `npx prisma migrate diff --config prisma7.config.ts --from-schema <사본> --to-schema prisma/schema.prisma --script` 출력을 마이그레이션 파일에 넣고, 맨 위에 한국어 설명 주석, 맨 끝에 CHECK 2개를 붙인다.
  4. `src/lib/problem/initial-temperature.ts`: 결정 사항 1의 규칙을 프론트 코드와 한 줄씩 같게 옮긴다 (순수 함수, Prisma 의존 없음).
  5. DTO 2개, 응답 타입 파일을 위 "API" 절대로 만든다. 응답 `from` 은 Prisma 행을 받는다. `OnboardingResponse.from` 은 jsonb 를 타입 가드로 검사해 모양이 맞는 항목만 낸다.
  6. `OnboardingService`:
     - `probes()`: 5개 구간 × 2개 플랫폼에 대해 `problem.findMany({ where: { platform, temperature: { gte, lte } }, orderBy: { externalId: 'asc' }, take: 2, include: { tags: TAGS } })` 10개를 `$transaction([...])` 으로 한 번에. 구간마다 `[leetcode[0], programmers[0], leetcode[1], programmers[1]]` 중 있는 것으로 앞에서 2개. `toListItem(p, null)` 로 변환. (`TAGS` 는 problems.service.ts 에 비공개 상수이므로 같은 모양을 이 서비스에 둔다.)
     - `saveOnboarding(userId, body)`: `platform:externalId` 로 중복 제거(마지막 답 유지, 처음 나온 위치 순서 유지) → `problem.findMany({ where: { OR: [{ platform, externalId }, …] }, select: { id, platform, externalId, temperature } })` → 찾은 것만 남긴다 → 0개면 `new BadRequestException({ message: '답변한 문제를 하나도 찾을 수 없다', errorCode: 'onboarding_no_known_problems' })` → `estimateTemperature` → `userOnboarding.upsert({ where: { userId }, create: {…}, update: { temperature, answers, completedAt: new Date() } })` → `OnboardingResponse.from`.
     - `deleteOnboarding(userId)`: `userOnboarding.deleteMany({ where: { userId } })`.
     - `settings(userId)`: `userOnboarding.findUnique` + `userPreference.findUnique` 를 `Promise.all` → `UserSettingsResponse`.
     - `updatePreferences(userId, body)`: `userPreference.upsert`. create 는 `platforms: body.platforms ?? 모든 Platform`, `defaultLanguage: body.defaultLanguage ?? null`; update 는 `undefined`/`null`(platforms) 아닌 필드만. 결과 → `PreferencesResponse.from`.
  7. 컨트롤러 2개 (JSDoc summary/remarks, `@CurrentUser() user: User`, `user.id` 를 서비스에 넘김). DELETE 는 `@HttpCode(204)` 로 `void` 반환.
  8. `OnboardingModule` 을 `ApiV1Module.imports` 와 `apiGroups` 의 api v1 `children` 양쪽에 추가 (`children` 에 빠지면 `/api/v1` prefix 가 안 붙는다).
- tests (Vitest, Prisma 는 `vi.fn()` 목 — `problems.service.spec.ts` 의 `setup()` 패턴):
  - `initial-temperature.spec.ts`: 빈 배열 → 30; 전부 쉬움 → 90 (클램프); 전부 어려움 → 10; `[{10,쉬움},{30,쉬움},{50,어려움},{70,어려움}]` → 35 (miss 0 인 c=30·40 의 평균); 일관되지 않은 답(동률 평균). 기대값이 헷갈리면 프론트 함수에 같은 입력을 넣어 확인한다 (최소 5개 케이스)
  - 서비스: probes 구간·플랫폼 번갈아 고르기와 2개 제한, 빈 구간 건너뛰기; saveOnboarding 의 중복 제거·모르는 문제 무시·0개면 400(`errorCode`)·DB 온도로 계산·upsert 인자; updatePreferences 의 생략/`null` 구분, 행이 없을 때 기본값; settings 가 행 없음 → `onboarding: null`, `preferences.updatedAt: null`
  - DTO: answers 0개·21개 실패, 잘못된 platform 실패; preferences 빈 배열·중복·잘못된 enum 실패, `defaultLanguage: null` 통과
  - 응답 타입: `OnboardingResponse.from` 이 모양이 틀린 jsonb 항목을 버림, `PreferencesResponse.from(null)` 기본값
- done-when:
  - `npm test` 통과, `npm run lint` 통과
  - `npx tsc --noEmit -p tsconfig.json` 에 **새 에러 없음** (기존 2개: `paginated.spec.ts`, `test/app.e2e-spec.ts` 는 알려진 것)
  - `npx prisma migrate diff --config prisma7.config.ts --from-schema <사본> --to-schema prisma/schema.prisma --script` 출력이 마이그레이션 파일의 CHECK 앞부분과 같다
  - `npx prisma generate --config prisma7.config.ts` 성공
  - `feat/onboarding` 에 커밋 (`feat(onboarding): 온보딩 초기 온도·사용자 설정 저장 API`), push 하지 않음

## 다른 기능과 겹치는 파일

| 파일 | 이 기능이 고치는 곳 | 머지 메모 |
|---|---|---|
| `prisma/schema.prisma` | `model User` 의 관계 필드 끝(`temperatureVotes TemperatureVote[]` 다음 줄)에 `onboarding UserOnboarding?`, `preference UserPreference?` 2줄; 파일 끝에 `UserOnboarding`, `UserPreference` 모델 | 다른 기능도 같은 자리에 관계 줄·모델을 붙인다 → 양쪽 다 남기는 단순 충돌. `User` 스칼라 컬럼은 건드리지 않음 |
| `prisma/migrations/` | 새 폴더 `20261207140000_user_onboarding_preference` | 다른 기능과 타임스탬프가 겹치면 하나를 늦춘다 |
| `src/app/app.routes.ts` | import 1줄(`OnboardingModule`), api v1 `children` 배열에 `OnboardingModule` | 배열 한 줄 충돌 → 둘 다 남김 |
| `src/module/api/api-v1.module.ts` | import 1줄, `imports` 배열에 `OnboardingModule` | 같음 |
| `src/module/api/users/**` | **고치지 않음** (`UserResponse`, `users.controller.ts` 그대로) | `ranking` 의 `PATCH /users/me` 와 경로가 겹치지 않음 (`/users/me/settings`, `/users/me/onboarding`, `/users/me/preferences` 는 이 모듈) |
| `src/module/api/problems/problem.mapper.ts` | 읽기만 (`toListItem` import) | 다른 기능이 시그니처를 바꾸면 probes 호출부를 맞춘다 |
