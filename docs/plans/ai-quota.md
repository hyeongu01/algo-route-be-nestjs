# AI 사용 한도 + LLM 설정 정리

## 목표
1. LLM 을 쓰지 않는 서버는 LLM 환경변수 없이도 시작된다. (P1)
2. 사용자별로 AI 기능(문제 추천 `recommend`, 풀이 분석 `analysis`)을 하루 N회로 제한한다.

## 확정 결정
- 인증: 사용자용 AI 기능은 `/api/v1` 의 기존 `@ApiAuth()` / `@CurrentUser()` 를 그대로 쓴다. `/ai` 영역 가드는 외부 제공이 필요해질 때 따로 만든다.
- 카운터: Redis 해시. 키 `ai:quota:{userId}:{YYYYMMDD}`, 필드 = feature, 값 = 오늘 사용 횟수.
- 날짜 기준 UTC. 키가 처음 생길 때만 TTL 30시간(108000초)을 건다 (`EXPIRE ... NX`).
- 차감은 호출 전, Lua 로 원자적으로: `HINCRBY +1` → 한도 초과면 `HINCRBY -1` 하고 거절.
- 호출이 실패하면 같은 날짜 키에서 `HINCRBY -1` 로 되돌린다 (0 아래로 내려가지 않게).
- 한도 초과: 429, `errorCode: AI_QUOTA_EXCEEDED`, `details: { feature, limit, remaining, resetAt }` (`resetAt` = 다음 UTC 자정, epoch ms).
- 한도 설정: `AI_RECOMMEND_DAILY_LIMIT=5`, `AI_ANALYSIS_DAILY_LIMIT=5` (기능별로 따로). 기능을 더하면 `feature` 값만 늘린다.

## 작업 분할 (편집 범위가 겹치지 않는다)

### 작업 A — LLM 설정 정리 + 환경변수 선언
소유 파일:
- `src/config/namespace/llm.config.ts`
- `src/config/env.validation.ts`
- `src/config/config.module.ts`
- `src/lib/llm/llm.module.ts`, `src/lib/llm/llm.service.ts`
- `.env.example`, `README.md` (LLM·AI 한도 관련 부분만)
- 이 파일들의 spec

해야 할 일:
- `LLM_PROVIDER` 를 선택 사항으로. 정하면 그 공급자 키는 필수, 안 정하면 키 없이 앱이 시작된다.
- `ANTHROUTIC_API_KEY` 오타 → `ANTHROPIC_API_KEY` (`llm.config.ts`).
- `llmConfig` 를 `config.module.ts` 의 `load` 에 등록.
- `llm.module.ts` 의 모델 등록을 `LLM_PROVIDER` 와 맞춘다 (지금은 anthropic 고정). `LlmService` 를 provider/export 에 등록.
- 환경변수 `AI_RECOMMEND_DAILY_LIMIT`, `AI_ANALYSIS_DAILY_LIMIT` 를 `env.validation.ts` 에 선언 (정수, 0 이상, 기본 5). `.env.example`, README 에 적는다.
- 작업 B 의 파일(`src/lib/ai-quota/**`)은 건드리지 않는다.

### 작업 B — AI 사용 한도 모듈
소유 파일 (새 폴더, 전부 새 파일): `src/lib/ai-quota/**`
- `ai-quota.module.ts`, `ai-quota.service.ts`, `ai-quota.config.ts`, `ai-quota-exceeded.exception.ts`, Lua 스크립트, spec

해야 할 일:
- `AiQuotaService.consume(feature, userId)` / `refund(feature, userId)` / (선택) `remaining(feature, userId)`.
- 위 결정대로 해시 + Lua + TTL 30시간 + UTC 날짜 키.
- 한도 설정은 `ai-quota.config.ts` 의 `registerAs('aiQuota', ...)` 로 직접 읽고 모듈 안에서 `ConfigModule.forFeature` 로 등록한다 (`config.module.ts` 를 건드리지 않는다). 환경변수 검증은 작업 A 가 맡는다.
- `AiQuotaExceededException` (429, `errorCode: AI_QUOTA_EXCEEDED`, details 위 형식). 프로젝트의 기존 `errorCode` 방식을 따른다.
- 기능 서비스가 쓰기 쉬운 헬퍼(실패 시 자동 환불): `withQuota(feature, userId, fn)`.
- 단위 테스트(Vitest): 한도 도달, 환불, 날짜가 바뀌면 새 키, feature 별 독립, 환불이 0 아래로 안 내려감.
- A 의 파일은 건드리지 않는다. 아직 AI 기능이 없으므로 컨트롤러 연결은 하지 않는다.

## 완료 확인 (메인 세션)
- 두 작업이 끝나면 메인에서 `git status` 로 편집 범위 위반 확인 → `npm run build`, `npm test`, lint.
- 앱이 LLM 환경변수 없이 시작되는지, 한도 서비스가 Redis 에서 동작하는지 확인.

## 이번 범위 밖
- 추천·분석 기능 자체, `/ai` 영역 가드, 외부 API 키 발급.
