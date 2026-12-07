# 문제 Q&A 게시판 (백엔드)

- plan: board
- branch: feat/board
- base-branch: feat/temperature
- frontend-plan: algo-route/docs/api-plans/board.md
- status: draft

## 목표

프론트 요청 BR-5(`algo-route/docs/api-plans/user.backend-requests.md`)를 구현한다. 문제마다 질문·답변 게시판을 두고, 그 문제에 풀이 기록이 있는 사용자만 글을 쓴다. 질문 작성자는 답변 하나를 채택한다. 홈에는 전체 문제의 최근 질문을 보여준다. 지금 프론트는 `src/data/board.ts` 목업 + localStorage 를 쓰고 있다.

## 결정 사항

1. **모듈**: 새 기능 모듈 `BoardModule` (`src/module/api/board/`). 문제 모듈(`src/module/api/problems/`)은 **건드리지 않는다** (다른 기능과 겹치지 않게).
2. **컨트롤러 두 개 (인증 방식별)**: `ApiAuthGuard` 는 `IS_AUTH_OPTIONAL` 을 `getAllAndOverride([handler, class])` 로 읽으므로, `@ApiOptionalAuth()` 컨트롤러 안에서 메서드에 `@ApiAuth()` 를 붙여도 로그인이 강제되지 않는다. 그래서 `ProblemsController`/`MyProblemController` 처럼 나눈다.
   - `BoardController` — `@ApiOptionalAuth()`, 읽기 3개. 비로그인도 된다. 로그인했으면 `mine` 이 채워진다.
   - `MyBoardController` — `@ApiAuth()`, 쓰기 7개.
   - 두 컨트롤러 모두 `@Controller()` (prefix 없음) 로 두고 메서드에 전체 경로(`problems/:platform/:externalId/questions`, `questions/:id`, `answers/:id`)를 쓴다. `@ApiTags('board')`.
3. **읽기는 공개**: 목록·상세는 누구나 읽을 수 있다. "풀기 전에 정답이 보이지 않게" 는 스포일러 회피(UX)이지 보안이 아니므로 프론트가 가린다 (풀이 기록이 없으면 Q&A 화면을 잠금). 서버는 `spoiler` 플래그만 저장·반환한다.
4. **쓰기 권한**: 질문 작성, 답변 작성은 **그 문제(답변은 질문의 문제)에 풀이 기록(통과·실패 무관)이 1건 이상** 있어야 한다. 없으면 `403`, `errorCode: 'no_attempts'` — 체감 온도 투표(`ProblemsService.voteTemperature`)와 같은 조건·같은 코드다 (기존 errorCode 는 모두 snake_case 소문자). 풀이 기록은 지울 수 없으므로 수정·삭제·채택 때는 다시 검사하지 않는다.
5. **수정·삭제는 작성자만**: 남의 글이면 `403`, `errorCode: 'not_author'`. 채택(`PUT .../accepted`)은 질문 작성자만 (`not_author`).
6. **삭제 규칙 (항상 soft delete)** — 질문·답변 모두 `deletedAt DateTime?` 컬럼을 둔다. 답변 유무·채택 여부와 상관없이 **DELETE 는 언제나 `deletedAt = now()` 만 넣고 행은 남긴다** (`204`). 하드 삭제 분기를 두지 않는다 (규칙 하나).
   - 응답 모양: `deleted: true` 이면 `title: ''`, `body: ''`, `author: null`, `spoiler: false`, `mine: false`, `editedAt: null` 로 내보낸다 (작성자·내용 숨김). `id`, `createdAt`, `answerCount`, `acceptedAnswerId`/`accepted` 는 그대로. 프론트는 `deleted` 만 보고 "삭제된 글입니다" 를 그린다.
   - 삭제된 질문 아래 답변은 그대로 보이고, 채택된 답변이 삭제돼도 `acceptedAnswerId`·`accepted` 는 유지된다 (자리표시로 보임).
   - 삭제된 글은 수정·삭제·답변 달기·채택 대상이 될 수 없다 → `409`, `errorCode: 'post_deleted'` (질문이 삭제됐으면 답변 작성·채택 변경도 409, 삭제된 답변을 채택하려 해도 409). 검사 순서: 없음 404 → 삭제됨 409 → 남의 글 403.
   - 경쟁 상태: `updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date() } })` 로 지우고 `count === 0` 이면 409 `post_deleted`.
   - 회원 탈퇴(아직 없음)·문제 삭제 때는 DB `ON DELETE CASCADE` 로 실제 행이 같이 지워진다 (아래 DB 변경).
   - **목록 노출**: 문제별 질문 목록은 `where: { problemId, OR: [{ deletedAt: null }, { answers: { some: { deletedAt: null } } }] }` — 삭제된 질문은 살아 있는 답변이 있을 때만 자리표시로 남는다 (count 도 같은 where). 홈 최근 질문(`/questions`)은 `deletedAt: null` 만. 질문 상세(`GET /questions/{id}`)는 삭제된 질문도 200 으로 자리표시를 준다 (링크가 깨지지 않게).
   - `answerCount` 는 **삭제되지 않은 답변 수**. 상세의 `answers` 에는 삭제된 답변도 자리표시로 포함한다 (스레드 맥락 유지).
7. **채택**: `PUT /questions/{id}/accepted { answerId: string | null }`. 이 질문의 답변이어야 한다 (아니면 `400`, `errorCode: 'answer_not_in_question'`). 내 답변도 채택할 수 있다. 다른 답변으로 바꾸기, `null` 로 취소 가능. 채택은 질문의 `editedAt` 을 바꾸지 않는다.
8. **`canPost` 는 추가하지 않는다**: 문제 상세의 `my.attemptCount > 0` 과 같은 뜻이라 프론트가 그걸로 판단한다 (문제 모듈 응답을 바꾸지 않음 → 다른 기능과 겹침 없음). Swagger 설명에 이 규칙을 적는다.
9. **`questionCount` 도 추가하지 않는다**: 문제 목록 화면은 질문 수를 보여주지 않고, 상세의 Q&A 링크는 `GET .../questions?size=1` 의 `pagination.total` 로 센다 (요청 1개, N+1 아님). 문제 상세는 프론트가 서버에서 시간 단위로 캐시하므로 거기에 넣으면 숫자가 늦게 바뀐다.
10. **길이 제한** (class-validator):
    - 질문 제목: 앞뒤 공백 제거 후 1~100자.
    - 질문 본문, 답변 본문: 1~10,000자, 공백만은 불가 (`@Matches(/\S/)`). 코드 들여쓰기 때문에 **본문은 trim 하지 않는다**.
    - `spoiler`: boolean, 작성 시 생략하면 `false`.
11. **정렬·페이지**:
    - 문제별 질문 목록, 최근 질문(전체): `PageQuery`(page, size ≤100, 기본 20), `createdAt desc, id desc`.
    - 상세의 답변: 페이지 없이 전부. **채택된 답변 먼저, 그다음 오래된 순**(`createdAt asc, id asc`). 정렬은 서비스에서 한다.
12. **작성자 표시**: `BoardAuthorResponse { name, picture }` — `User.name`, `User.picture`. 사용자 id·이메일은 내보내지 않는다 (내 글 판별은 `mine`). 표시 이름 변경은 다른 기능(BR-6)이 하고, 여기서는 `User.name` 을 그대로 읽는다.
13. **수정 시각**: `@updatedAt` 대신 `editedAt DateTime?` — 작성자가 PATCH 로 고칠 때만 `new Date()` 를 넣는다 (채택, 답변 추가로 "수정됨" 이 뜨지 않게). 응답 `editedAt: DateResponse | null`.
14. **이름 충돌 방지**: 다른 기능(온보딩 문항 등)과 Swagger 스키마·Prisma 모델 이름이 겹치지 않도록 모든 이름에 `Board` 를 붙인다 (`BoardQuestion`, `BoardQuestionResponse`, `CreateBoardQuestionBody` …).
15. **응답 변환**: 응답 클래스의 정적 `from(row, userId)` (AGENTS.md 규칙). Prisma `include` 상수와 row 타입은 `board.include.ts` 한 곳에 둔다 (서비스·응답 타입이 서로 import 하지 않게).

## API

모두 `/api/v1` 아래. 정상 응답은 공용 래퍼(`@ApiSuccessResponse` / `@ApiPaginatedResponse`), 에러는 `type: ErrorResponse`. 400 은 공통 설명 `'형식이 틀림 (error.details 에 항목별 메시지)'` (`my-problem.controller.ts` 의 `BAD_REQUEST` 와 같은 문구).

| 메서드 | 경로 | 컨트롤러.메서드 (operationId) | 인증 | 요청 | 정상 응답 | 에러 |
|---|---|---|---|---|---|---|
| GET | `/problems/{platform}/{externalId}/questions` | `BoardController_listProblemQuestions` | 선택 | `PageQuery` | 200 `@ApiPaginatedResponse(BoardQuestionResponse)` | 404 없는 문제 |
| GET | `/questions` | `BoardController_listRecentQuestions` | 선택 | `PageQuery` | 200 `@ApiPaginatedResponse(BoardQuestionResponse)` (전체 문제, 최신순) | - |
| GET | `/questions/{id}` | `BoardController_getQuestion` | 선택 | - | 200 `@ApiSuccessResponse(BoardQuestionDetailResponse)` | 404 없는 질문 |
| POST | `/problems/{platform}/{externalId}/questions` | `MyBoardController_createQuestion` | 필수 | `CreateBoardQuestionBody` | 201 `@ApiSuccessResponse(BoardQuestionResponse, { status: 201 })` | 400, 401, 403 `no_attempts`, 404 없는 문제 |
| PATCH | `/questions/{id}` | `MyBoardController_updateQuestion` | 필수 | `UpdateBoardQuestionBody` | 200 `BoardQuestionResponse` | 400, 401, 403 `not_author`, 404, 409 `post_deleted` |
| DELETE | `/questions/{id}` | `MyBoardController_deleteQuestion` | 필수 | - | 204 (`@HttpCode(204)`, `@ApiNoContentResponse`) | 401, 403 `not_author`, 404, 409 `post_deleted` (이미 삭제됨) |
| POST | `/questions/{id}/answers` | `MyBoardController_createAnswer` | 필수 | `CreateBoardAnswerBody` | 201 `@ApiSuccessResponse(BoardAnswerResponse, { status: 201 })` | 400, 401, 403 `no_attempts`, 404 없는 질문, 409 `post_deleted` (삭제된 질문) |
| PUT | `/questions/{id}/accepted` | `MyBoardController_acceptAnswer` | 필수 | `AcceptBoardAnswerBody` | 200 `BoardQuestionResponse` | 400 (형식, `answer_not_in_question`), 401, 403 `not_author`, 404, 409 `post_deleted` (질문 또는 고른 답변이 삭제됨) |
| PATCH | `/answers/{id}` | `MyBoardController_updateAnswer` | 필수 | `UpdateBoardAnswerBody` | 200 `BoardAnswerResponse` | 400, 401, 403 `not_author`, 404 없는 답변, 409 `post_deleted` |
| DELETE | `/answers/{id}` | `MyBoardController_deleteAnswer` | 필수 | - | 204 | 401, 403 `not_author`, 404, 409 `post_deleted` (이미 삭제됨) |

경로 파라미터: `platform` 은 `ParseEnumPipe(Platform)` + `@ApiParam({ name: 'platform', enum: Platform, enumName: 'Platform' })`, `externalId` 는 `MyProblemController` 와 같은 `@ApiParam` 설명. `id` 는 `@ApiParam({ name: 'id', description: '질문 id (ULID)' })` / `'답변 id (ULID)'`. 404 메시지: `'문제를 찾을 수 없습니다'`, `'질문을 찾을 수 없습니다'`, `'답변을 찾을 수 없습니다'`.

Swagger summary·description 은 메서드 위 JSDoc (AGENTS.md). 쓰기 라우트의 `@remarks` 에 권한 규칙을 적는다 — 예: 질문 작성 "그 문제에 풀이 기록(통과·실패 모두)이 있어야 한다. 프론트는 문제 상세 my.attemptCount > 0 으로 미리 판단한다."

### 응답 타입 — `src/module/api/board/type/board.response.type.ts`

```ts
/** 글쓴이 (공개 필드만) */
export class BoardAuthorResponse {
  @ApiProperty({ description: '표시 이름', example: 'kim' }) name: string;
  @ApiProperty({ type: String, nullable: true, description: '프로필 사진 URL. 없으면 null' }) picture: string | null;
}

/** 질문이 달린 문제 (최근 질문 목록에서 링크용) */
export class BoardProblemResponse {
  @ApiProperty({ enum: Platform, enumName: 'Platform' }) platform: Platform;
  @ApiProperty({ example: 'move-zeroes', description: '플랫폼의 문제 식별자' }) externalId: string;
  @ApiProperty({ example: 'Move Zeroes' }) title: string;
}

export class BoardQuestionResponse {
  @ApiProperty({ description: '질문 id (ULID)' }) id: string;
  @ApiProperty({ type: BoardProblemResponse }) problem: BoardProblemResponse;
  @ApiProperty({ description: '삭제된 질문. true 면 title·body 는 빈 문자열, author 는 null, spoiler·mine 은 false, editedAt 은 null' }) deleted: boolean;
  @ApiProperty({ type: BoardAuthorResponse, nullable: true, description: '삭제된 글이면 null' }) author: BoardAuthorResponse | null;
  @ApiProperty({ maxLength: 100, description: '삭제된 글이면 빈 문자열' }) title: string;
  @ApiProperty({ maxLength: 10000, description: '삭제된 글이면 빈 문자열' }) body: string;
  @ApiProperty({ description: '풀이 내용 포함. 프론트가 가려서 보여준다' }) spoiler: boolean;
  @ApiProperty({ description: '삭제되지 않은 답변 수' }) answerCount: number;
  @ApiProperty({ type: String, nullable: true, description: '채택된 답변 id. 없으면 null' }) acceptedAnswerId: string | null;
  @ApiProperty({ description: '로그인 사용자가 쓴 글. 비로그인이면 false' }) mine: boolean;
  @ApiProperty({ type: DateResponse }) createdAt: DateResponse;
  @ApiProperty({ type: DateResponse, nullable: true, description: '작성자가 마지막으로 고친 시각. 고친 적 없으면 null' }) editedAt: DateResponse | null;

  static from(row: BoardQuestionRow, userId: string | null): BoardQuestionResponse;
}

export class BoardAnswerResponse {
  @ApiProperty({ description: '답변 id (ULID)' }) id: string;
  @ApiProperty() questionId: string;
  @ApiProperty({ description: '삭제된 답변. true 면 body 는 빈 문자열, author 는 null, spoiler·mine 은 false, editedAt 은 null' }) deleted: boolean;
  @ApiProperty({ type: BoardAuthorResponse, nullable: true, description: '삭제된 글이면 null' }) author: BoardAuthorResponse | null;
  @ApiProperty({ maxLength: 10000, description: '삭제된 글이면 빈 문자열' }) body: string;
  @ApiProperty() spoiler: boolean;
  @ApiProperty({ description: '채택된 답변 (삭제돼도 유지)' }) accepted: boolean;
  @ApiProperty({ description: '로그인 사용자가 쓴 글. 비로그인이면 false' }) mine: boolean;
  @ApiProperty({ type: DateResponse }) createdAt: DateResponse;
  @ApiProperty({ type: DateResponse, nullable: true }) editedAt: DateResponse | null;

  /** acceptedAnswerId: 질문의 채택 답변 id */
  static from(row: BoardAnswerRow, acceptedAnswerId: string | null, userId: string | null): BoardAnswerResponse;
}

export class BoardQuestionDetailResponse extends BoardQuestionResponse {
  @ApiProperty({ type: [BoardAnswerResponse], description: '채택된 답변 먼저, 그다음 오래된 순. 삭제된 답변도 자리표시(deleted: true)로 포함' })
  answers: BoardAnswerResponse[];

  static fromDetail(row: BoardQuestionDetailRow, userId: string | null): BoardQuestionDetailResponse;
}
```

- `deleted = row.deletedAt !== null`. 삭제된 글은 결정 사항 6 의 값으로 덮어쓴다 (한 곳 — 파일 안 작은 함수로 공통화).
- `mine = !deleted && userId !== null && row.authorId === userId`.
- `answerCount = row._count.answers` (include 에서 `deletedAt: null` 로 센 값).
- 정적 메서드 이름이 부모와 겹쳐 타입 오류가 나지 않게 상세는 `fromDetail` 로 한다.

### 요청 DTO — `src/module/api/board/dto/board.body.ts`

```ts
export class CreateBoardQuestionBody {
  // @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(100)   ApiProperty({ minLength: 1, maxLength: 100, description: '앞뒤 공백은 지운다' })
  title: string;
  // @IsString() @Matches(/\S/, { message: '내용을 입력하세요' }) @MaxLength(10000)   ApiProperty({ maxLength: 10000 })
  body: string;
  // @IsOptional() @IsBoolean()   ApiPropertyOptional({ default: false })
  spoiler?: boolean;
}
export class UpdateBoardQuestionBody   // 모든 필드 선택(@IsOptional), 검증 규칙은 위와 같음. 보낸 필드만 바꾼다
  { title?: string; body?: string; spoiler?: boolean }
export class CreateBoardAnswerBody { body: string; spoiler?: boolean }      // 규칙 같음
export class UpdateBoardAnswerBody { body?: string; spoiler?: boolean }
export class AcceptBoardAnswerBody {
  // @ValidateIf((o) => o.answerId !== null) @IsString() @Length(26, 26)
  // ApiProperty({ type: String, nullable: true, description: '채택할 답변 id. null 이면 채택 취소' })
  answerId: string | null;   // 필수 (생략하면 400), null 허용
}
```

`trim` 변환은 `create-attempt.body.ts` 의 `trimOrNull` 처럼 파일 안에 작은 함수로 둔다 (`value` 가 문자열일 때만 `trim()`).

## DB 변경

`prisma/schema.prisma` — 파일 끝에 두 모델 추가, `User`·`Problem` 에 관계 필드만 추가:

```prisma
model User {
  ...
  temperatureVotes TemperatureVote[]
+ boardQuestions   BoardQuestion[]
+ boardAnswers     BoardAnswer[]
}

model Problem {
  ...
  temperatureVotes TemperatureVote[]
+ boardQuestions   BoardQuestion[]
}

/// 문제 Q&A 게시판 질문. 그 문제에 풀이 기록이 있는 사용자만 쓴다.
/// 삭제는 soft delete (deletedAt). 실제 행은 회원·문제 삭제 때만 CASCADE 로 지워진다
model BoardQuestion {
  id               String    @id @default(ulid()) @db.Char(26)
  problemId        String    @map("problem_id") @db.Char(26)
  authorId         String    @map("author_id") @db.Char(26)
  title            String
  body             String
  /// 풀이 내용 포함 (프론트가 가려서 보여준다)
  spoiler          Boolean   @default(false)
  /// 채택된 답변. 질문 작성자가 고른다 (이 질문의 답변인지는 서비스에서 확인)
  acceptedAnswerId String?   @unique @map("accepted_answer_id") @db.Char(26)
  createdAt        DateTime  @default(now()) @map("created_at")
  /// 작성자가 마지막으로 고친 시각. 채택은 수정으로 치지 않는다
  editedAt         DateTime? @map("edited_at")
  /// 삭제 시각 (soft delete). 응답에서 제목·본문·작성자를 숨긴다
  deletedAt        DateTime? @map("deleted_at")

  problem        Problem       @relation(fields: [problemId], references: [id], onDelete: Cascade)
  author         User          @relation(fields: [authorId], references: [id], onDelete: Cascade)
  acceptedAnswer BoardAnswer?  @relation("BoardAcceptedAnswer", fields: [acceptedAnswerId], references: [id], onDelete: SetNull)
  answers        BoardAnswer[] @relation("BoardQuestionAnswers")

  /// 문제별 목록 (최신순)
  @@index([problemId, createdAt])
  /// 홈 최근 질문
  @@index([createdAt])
  @@index([authorId])
  @@map("board_question")
}

/// 질문의 답변. 삭제는 soft delete (deletedAt)
model BoardAnswer {
  id         String    @id @default(ulid()) @db.Char(26)
  questionId String    @map("question_id") @db.Char(26)
  authorId   String    @map("author_id") @db.Char(26)
  body       String
  spoiler    Boolean   @default(false)
  createdAt  DateTime  @default(now()) @map("created_at")
  editedAt   DateTime? @map("edited_at")
  /// 삭제 시각 (soft delete). 응답에서 본문·작성자를 숨긴다
  deletedAt  DateTime? @map("deleted_at")

  question   BoardQuestion  @relation("BoardQuestionAnswers", fields: [questionId], references: [id], onDelete: Cascade)
  author     User           @relation(fields: [authorId], references: [id], onDelete: Cascade)
  /// 이 답변을 채택한 질문 (있으면 하나)
  acceptedIn BoardQuestion? @relation("BoardAcceptedAnswer")

  @@index([questionId, createdAt])
  @@index([authorId])
  @@map("board_answer")
}
```

- 마이그레이션 폴더: `prisma/migrations/20261208120000_board/migration.sql` (손으로 작성, 내용은 아래 diff 출력과 같아야 함). 병렬 기능이 같은 타임스탬프를 쓰면 오케스트레이터가 머지 때 이름을 바꾼다.
- 예상 SQL: `CREATE TABLE "board_question"`, `CREATE TABLE "board_answer"`, 인덱스 6개(`board_question_accepted_answer_id_key` UNIQUE, `board_question_problem_id_created_at_idx`, `board_question_created_at_idx`, `board_question_author_id_idx`, `board_answer_question_id_created_at_idx`, `board_answer_author_id_idx`), FK 5개 (`problem_id`/`author_id`/`question_id` 는 `ON DELETE CASCADE`, `accepted_answer_id` 는 `ON DELETE SET NULL`, 모두 `ON UPDATE CASCADE`). 질문↔답변이 서로 참조하므로 FK 는 테이블 생성 뒤 `ALTER TABLE ... ADD CONSTRAINT` 로 붙는다 (Prisma 기본 출력 그대로).
- 길이 제한은 DTO 에서만 한다 (DB CHECK 없음).
- `deleted_at` 에는 인덱스를 따로 두지 않는다 (문제별·최신순 인덱스로 범위가 이미 좁다).

## 작업 목록

| ID | 제목 | depends | branch | status |
|---|---|---|---|---|
| B1 | 게시판 스키마·마이그레이션·질문/답변/채택 API | - | feat/board | todo |

한 작업으로 둔다: 질문·답변·채택이 같은 스키마·모듈·서비스를 공유해서 둘로 나누면 `board.module.ts`, `board.service.ts`, 응답 타입 파일을 양쪽이 고쳐야 한다.

### B1 — 게시판 스키마·마이그레이션·질문/답변/채택 API

- owns:
  - `prisma/schema.prisma` (공유 — 위 DB 변경만: `User`·`Problem` 관계 필드 추가, 파일 끝에 두 모델 추가)
  - `prisma/migrations/20261208120000_board/migration.sql` (new)
  - `src/module/api/board/board.module.ts` (new)
  - `src/module/api/board/board.controller.ts` (new) — `BoardController`, 읽기
  - `src/module/api/board/my-board.controller.ts` (new) — `MyBoardController`, 쓰기
  - `src/module/api/board/board.service.ts` (new)
  - `src/module/api/board/board.service.spec.ts` (new)
  - `src/module/api/board/board.include.ts` (new) — Prisma include 상수, row 타입
  - `src/module/api/board/dto/board.body.ts` (new)
  - `src/module/api/board/dto/board.body.spec.ts` (new)
  - `src/module/api/board/type/board.response.type.ts` (new)
  - `src/module/api/board/type/board.response.type.spec.ts` (new)
  - `src/module/api/api-v1.module.ts` (공유 — `imports` 에 `BoardModule` 한 줄 + import 한 줄)
  - `src/app/app.routes.ts` (공유 — `api` v1 `children` 에 `BoardModule` 한 줄 + import 한 줄)
- reads:
  - `AGENTS.md` (규칙), `prisma7.config.ts`
  - `src/module/api/problems/problems.controller.ts`, `my-problem.controller.ts`, `problems.service.ts` (`findProblemId`, `voteTemperature` 의 `no_attempts` 검사), `problems.service.spec.ts` (Prisma mock 패턴), `dto/create-attempt.body.ts` (`trimOrNull`), `dto/create-attempt.body.spec.ts` (DTO 검증 테스트 패턴)
  - `src/module/cms/problems/cms-problems.controller.ts` (DELETE 204 문서화), `src/lib/prisma/prisma-errors.ts`
  - `src/common/pagination/page.query.ts`, `paginated.ts`, `src/common/response/api-success-response.decorator.ts`, `api-response.type.ts`, `src/common/type/date.response.type.ts`
  - `src/lib/auth/decorators/*.ts`, `src/lib/auth/guards/api-auth.guard.ts`
- steps:
  1. 브랜치: `git switch -c feat/board feat/temperature` (워크트리에서 `git log --oneline -1` 로 `525d522` 이후인지 확인). `node_modules` 가 없으면 메인 체크아웃에서 `cp -cR /Users/choihw/Desktop/projects/algo-route-be-nestjs/node_modules node_modules` (커밋 금지).
  2. 스키마 변경 전 사본: `git show feat/temperature:prisma/schema.prisma > /tmp/board-old.prisma` (스크래치 경로 아무 데나).
  3. `prisma/schema.prisma` 를 위 DB 변경대로 고친다. `npx prisma format --config prisma7.config.ts`, `npx prisma validate --config prisma7.config.ts`.
  4. `npx prisma migrate diff --config prisma7.config.ts --from-schema /tmp/board-old.prisma --to-schema prisma/schema.prisma --script` 출력을 `prisma/migrations/20261208120000_board/migration.sql` 로 저장한다 (DB 없이). 출력에 `board_*` 테이블 외의 변경(다른 테이블 ALTER/DROP)이 있으면 멈추고 보고한다.
  5. `npx prisma generate --config prisma7.config.ts` (생성 코드는 gitignore).
  6. `board.include.ts`:
     ```ts
     export const BOARD_AUTHOR = { select: { name: true, picture: true } } as const;
     export const QUESTION_INCLUDE = {
       author: BOARD_AUTHOR,
       problem: { select: { platform: true, externalId: true, title: true } },
       _count: { select: { answers: { where: { deletedAt: null } } } },
     } satisfies Prisma.BoardQuestionInclude;
     export const QUESTION_DETAIL_INCLUDE = {
       ...QUESTION_INCLUDE,
       answers: { include: { author: BOARD_AUTHOR }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
     } satisfies Prisma.BoardQuestionInclude;
     export const ANSWER_INCLUDE = { author: BOARD_AUTHOR } satisfies Prisma.BoardAnswerInclude;
     export type BoardQuestionRow = Prisma.BoardQuestionGetPayload<{ include: typeof QUESTION_INCLUDE }>;
     export type BoardQuestionDetailRow = Prisma.BoardQuestionGetPayload<{ include: typeof QUESTION_DETAIL_INCLUDE }>;
     export type BoardAnswerRow = Prisma.BoardAnswerGetPayload<{ include: typeof ANSWER_INCLUDE }>;
     ```
     (`Prisma` 는 `@/lib/prisma/generated/client.js` 에서 type import. 생성 타입 이름이 다르면 생성 코드에서 확인해 맞춘다.)
  7. `type/board.response.type.ts`: API 절의 클래스와 정적 메서드. `fromDetail` 은 답변을 **채택 먼저 → 나머지는 include 순서(오래된 순)** 로 정렬한다.
  8. `dto/board.body.ts`: API 절의 DTO 5개.
  9. `board.service.ts` (`PrismaService` 주입). 메서드:
     - `listByProblem(platform, externalId, query: PageQuery, userId | null)`: 문제 id 조회(없으면 404) → `$transaction([count, findMany({ where: { problemId, OR: [{ deletedAt: null }, { answers: { some: { deletedAt: null } } }] }, include: QUESTION_INCLUDE, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take })])` → `Paginated.of(items, query, total)`.
     - `listRecent(query, userId | null)`: 위와 같고 `where: { deletedAt: null }`.
     - `getQuestion(id, userId | null)`: `findUnique({ where: { id }, include: QUESTION_DETAIL_INCLUDE })`, 없으면 404 → `fromDetail` (삭제된 질문도 200, 자리표시).
     - `createQuestion(platform, externalId, userId, body)`: 문제 id → `requireAttempt(userId, problemId)` → `create({ data: { problemId, authorId: userId, title, body, spoiler: body.spoiler ?? false }, include: QUESTION_INCLUDE })`.
     - `updateQuestion(id, userId, body)`: `findOwnQuestion(id, userId)`(404 / 409 `post_deleted` / 403 `not_author`) → 보낸 필드만 + `editedAt: new Date()` 로 `update(..., include: QUESTION_INCLUDE)`.
     - `deleteQuestion(id, userId)`: `findOwnQuestion` → `updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date() } })`, `count === 0` → `postDeleted()`. 답변 유무와 무관하게 항상 이것만 한다.
     - `createAnswer(questionId, userId, body)`: 질문 조회(`select: { problemId: true, deletedAt: true }`, 없으면 404, 삭제됐으면 409 `post_deleted`) → `requireAttempt(userId, problemId)` → `boardAnswer.create({ ..., include: ANSWER_INCLUDE })` → `BoardAnswerResponse.from(row, null, userId)` (새 답변은 채택 전).
     - `updateAnswer(id, userId, body)`: `findOwnAnswer`(404 `'답변을 찾을 수 없습니다'` / 409 `post_deleted` / 403 `not_author`, `include: { acceptedIn: { select: { id: true } } }`) → update + `editedAt` → `from(row, row.acceptedIn ? row.id : null, userId)` (accepted 계산이 맞으면 방식은 자유).
     - `deleteAnswer(id, userId)`: `findOwnAnswer` → `updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date() } })`, `count === 0` → `postDeleted()`. 채택돼 있어도 지울 수 있고 `acceptedAnswerId` 는 그대로 둔다.
     - `acceptAnswer(questionId, userId, answerId | null)`: `findOwnQuestion` → `answerId` 가 있으면 `boardAnswer.findFirst({ where: { id: answerId, questionId }, select: { id: true, deletedAt: true } })`, 없으면 `BadRequestException({ message: '이 질문의 답변이 아닙니다', errorCode: 'answer_not_in_question' })`, 삭제된 답변이면 `postDeleted()` → `update({ data: { acceptedAnswerId: answerId }, include: QUESTION_INCLUDE })` (`editedAt` 건드리지 않음).
     - private `requireAttempt(userId, problemId)`: `attempt.findFirst({ where: { userId, problemId }, select: { id: true } })`, 없으면 `ForbiddenException({ message: '이 문제의 풀이 기록이 있어야 글을 쓸 수 있습니다', errorCode: 'no_attempts' })`.
     - private `postDeleted()`: `new ConflictException({ message: '삭제된 글입니다', errorCode: 'post_deleted' })`.
     - private `findOwnQuestion` / `findOwnAnswer`: 없으면 404, `deletedAt` 이 있으면 `postDeleted()`, 작성자가 아니면 `ForbiddenException({ message: '작성자만 할 수 있습니다', errorCode: 'not_author' })`.
  10. `board.controller.ts` (`@ApiTags('board') @ApiOptionalAuth() @Controller()`), `my-board.controller.ts` (`@ApiTags('board') @ApiAuth() @Controller()`): API 표의 메서드 이름·경로·데코레이터. 핸들러 메서드 이름은 operationId 뒷부분과 같게 (`listProblemQuestions`, `listRecentQuestions`, `getQuestion`, `createQuestion`, `updateQuestion`, `deleteQuestion`, `createAnswer`, `updateAnswer`, `deleteAnswer`, `acceptAnswer`). 사용자: 읽기는 `@OptionalUser() user: User | null` → `user?.id ?? null`, 쓰기는 `@CurrentUser() user: User`. JSDoc 으로 summary/`@remarks`.
  11. `board.module.ts`: `controllers: [BoardController, MyBoardController], providers: [BoardService]`, 주석 `/** 문제 Q&A 게시판 (/api/v1/problems/{platform}/{externalId}/questions, /questions, /answers) */`.
  12. `api-v1.module.ts` `imports` 와 `app.routes.ts` 의 api v1 `children` 에 `BoardModule` 추가 (둘 다 빠지면 안 됨).
  13. `npx nest build` 로 빌드(Swagger 플러그인 포함)가 되는지 확인한다. DB 가 없으므로 서버는 띄우지 않고 동작은 아래 테스트로 확인한다.
- tests (Vitest, Prisma 는 `vi.fn()` mock — `problems.service.spec.ts` 패턴):
  - `board.service.spec.ts`:
    - createQuestion: 풀이 기록 없으면 403 `no_attempts` 이고 `create` 를 부르지 않음 / 있으면 `authorId`·`spoiler: false` 기본값으로 저장, 응답 `mine: true`, `answerCount: 0`, `editedAt: null` / 없는 문제 404.
    - listByProblem: `where` 에 `problemId` 와 삭제 질문 OR 조건(결정 사항 6), `orderBy`, `skip`/`take` 인자 확인, `Paginated` 의 total, 비로그인이면 `mine: false`.
    - listRecent: `where: { deletedAt: null }`.
    - updateQuestion: 남의 글 403 `not_author` / 삭제된 글 409 `post_deleted` / 내 글이면 보낸 필드만 + `editedAt` 이 Date.
    - deleteQuestion: `updateMany` 에 `where: { id, deletedAt: null }`, `data.deletedAt` 이 Date / count 0 → 409 `post_deleted` / 이미 삭제된 질문 409 / 없는 질문 404 / `delete`·`deleteMany` 를 부르지 않음.
    - createAnswer: 질문 없음 404, 삭제된 질문 409 `post_deleted`, 풀이 기록 없음 403 `no_attempts`.
    - deleteAnswer: 채택된 답변도 soft delete 되고 질문의 `acceptedAnswerId` 를 건드리지 않음 / count 0 → 409 `post_deleted`.
    - acceptAnswer: 질문 작성자가 아니면 403, 다른 질문의 답변이면 400 `answer_not_in_question`, 삭제된 답변이면 409 `post_deleted`, `null` 이면 `findFirst` 없이 `acceptedAnswerId: null` 로 update.
    - 에러의 `errorCode` 는 `(e as HttpException).getResponse()` 로 확인.
  - `board.response.type.spec.ts`: `fromDetail` 이 채택 답변을 맨 앞으로, 나머지는 오래된 순, `accepted`·`mine` 계산, `editedAt` null 처리, 작성자에 이름·사진만 있음(id·email 없음). 삭제된 질문·답변: `deleted: true`, `title`/`body` 빈 문자열, `author: null`, `mine: false`(내 글이어도), `spoiler: false`, `editedAt: null`, 채택된 답변이 삭제돼도 `accepted: true`, 삭제된 질문의 살아 있는 답변은 그대로.
  - `board.body.spec.ts` (`plainToInstance` + `validate`): 제목 앞뒤 공백 제거·빈 제목 거절·101자 거절, 본문 공백만 거절·10,001자 거절·앞 공백 보존, `spoiler` 생략 허용, `AcceptBoardAnswerBody` 는 `null` 허용·생략 거절·26자가 아닌 문자열 거절.
- done-when:
  - `npm test` 통과 (새 spec 포함).
  - `npm run lint` 통과.
  - `npx tsc --noEmit -p tsconfig.json` 에 **새 오류 없음** (기존 오류 2개 `src/common/pagination/paginated.spec.ts`, `test/app.e2e-spec.ts` 는 알려진 것).
  - `npx prisma validate --config prisma7.config.ts` 통과, 그리고 4단계 `migrate diff` 를 다시 돌린 출력이 `migration.sql` 과 같다 (`diff` 로 비교, 차이 없음).
  - `api-v1.module.ts` imports 와 `app.routes.ts` children 둘 다에 `BoardModule` 이 있다.
  - `src/module/api/problems/` 아래 파일 변경 없음 (`git diff --stat feat/temperature -- src/module/api/problems` 비어 있음).
  - 커밋: `feat(board): 문제 Q&A 게시판 API` + Co-Authored-By 줄. push 하지 않는다.

## 다른 기능과 겹치는 파일

| 파일 | 이 기능의 변경 | 겹칠 수 있는 기능 | 머지 메모 |
|---|---|---|---|
| `prisma/schema.prisma` | `User` 에 `boardQuestions`, `boardAnswers` 두 줄 (`temperatureVotes` 다음), `Problem` 에 `boardQuestions` 한 줄 (`temperatureVotes` 다음), 파일 끝에 `BoardQuestion`·`BoardAnswer` 모델 | 다른 모든 DB 기능(랭킹, 추천 등 — `User`/`Problem` 관계 필드 추가, 파일 끝 모델 추가) | 같은 위치에 줄을 추가하므로 텍스트 충돌은 나도 양쪽 줄을 모두 남기면 된다. 머지 후 `prisma validate`, `prisma generate` |
| `prisma/migrations/` | 새 폴더 `20261208120000_board` 만 | 다른 기능의 새 마이그레이션 폴더 | 폴더 이름(타임스탬프)이 같으면 하나를 바꾼다. 서로 다른 테이블만 만들므로 순서 무관 |
| `src/module/api/api-v1.module.ts` | import 1줄 + `imports` 배열에 `BoardModule` | api 영역에 모듈을 추가하는 모든 기능 | 양쪽 줄 모두 유지 |
| `src/app/app.routes.ts` | import 1줄 + api v1 `children` 에 `BoardModule` | 위와 같음 | 양쪽 줄 모두 유지 |
| `src/module/api/problems/*` | **변경 없음** (`canPost`, `questionCount` 를 넣지 않기로 함 — 결정 사항 8·9) | 문제 응답을 바꾸는 기능 | 겹침 없음 |
