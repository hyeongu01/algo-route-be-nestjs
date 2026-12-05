---
name: problem-import
description: 리트코드·프로그래머스 문제를 algo-route DB 에 가져온다. 플랫폼에서 메타데이터와 원문을 읽고, 원문을 저장하지 않은 채 summary(새로 쓴 요약)와 constraints(입력 제한)를 초안으로 만들어 사용자 검토 후 넣는다. 플랫폼만 주면 summary·constraints 가 빈 기존 문제를 채운다. "문제 가져와", "문제 추가", "요약 채워" 같은 요청에 쓴다.
argument-hint: <leetcode|programmers> [slug·문제 번호·URL ...]
---

# 문제 가져오기

인자: `$ARGUMENTS`

- `<플랫폼> <문제...>`: 그 문제들을 새로 가져온다 (이미 있으면 summary·constraints 등을 갱신).
  리트코드는 slug(`two-sum`) 또는 URL, 프로그래머스는 문제 번호(`42576`) 또는 URL.
- `<플랫폼>` 만: summary 나 constraints 가 빈 그 플랫폼의 기존 문제를 채운다.
  빈 문제가 없으면 어떤 문제를 추가할지 사용자에게 묻는다.
- 플랫폼이 없거나 `leetcode`·`programmers` 가 아니면 사용법을 알려주고 멈춘다.

## 원칙 (저작권)

문제 본문은 저장하지 않는다. 원문은 요약·제한을 쓰려고 **읽기만** 한다.

- 원문(`original`)은 스크래치패드의 임시 파일에만 두고, 저장소·DB·답변에 옮기지 않는다. 끝나면 지운다.
- summary 는 원문 문장을 옮기거나 번역하지 말고 새로 쓴다. 예제 입출력, 그림 설명, 이야기 설정(인물·배경)은 넣지 않는다.

## 순서

모든 명령은 저장소 루트에서 실행한다. DB 를 쓰는 명령은 `--env-file=.env.dev` 를 붙인다 (운영 DB 라면 사용자에게 어느 env 파일인지 먼저 묻는다).

1. **빌드**: `npm run build` (스크립트가 dist 의 Prisma 클라이언트와 meta 검증을 쓴다).
2. **대상 정하기**: 플랫폼만 받았으면
   `node --env-file=.env.dev scripts/problems.mjs missing <플랫폼>` 으로 빈 문제의 externalId 를 얻는다.
3. **가져오기**: `node scripts/problems.mjs fetch <플랫폼> <ref...> > <스크래치패드>/problems-fetched.json`
   - 한 번에 10개 이하로 나눈다 (요청 사이에 0.7초 쉰다). 많으면 묶음마다 4~6단계를 반복한다.
   - `error` 가 있는 항목(없는 문제, 유료 문제, 페이지 형식 변경)은 빼고 마지막에 보고한다.
4. **초안 쓰기**: 각 항목의 `original` 을 읽고 `<스크래치패드>/problems-drafts.json` 을 쓴다.
   fetch 결과에서 `original`, `platformName`, `error` 를 빼고 아래 필드를 채운다.
   - `summary`: 한국어 2~4문장, 500자 이하. **무엇이 주어지고 무엇을 구하는지**를 쓴다
     (입력의 모양, 출력, 핵심 조건). 풀이 방법·힌트·자료구조 이름은 쓰지 않는다
     (AI 가 사용자의 풀이를 평가할 때 기준이 될 "문제가 요구하는 것"이어야 한다).
   - `constraints`: 원문의 제한사항을 한 줄에 하나씩, 숫자·변수 중심으로 짧게.
     표기는 `1 ≤ n ≤ 10^5`, `-10^9 ≤ nums[i] ≤ 10^9` 처럼 `≤`·`^` 를 쓰고, 프로그래머스의 서술형은
     `participant 길이: 1 ~ 100,000` 처럼 줄인다. 시간복잡도 판단에 필요 없는 문장(설명문)은 빼되,
     "답은 항상 하나", "중복 이름 가능" 같은 조건은 짧게 남긴다. 원문의 숫자를 바꾸지 않는다.
   - `tags` 에 `name: null` 이 있으면 한국어 이름을 붙인다 (기존 태그 이름 표기에 맞춘다).
   - `title`, `url`, `spice`, `meta` 는 fetch 결과 그대로 둔다.
   - **숫자 대조**: `node scripts/problems.mjs check <fetched.json> <drafts.json>`.
     "원문에 없는 숫자"가 나오면 원문을 다시 보고 고친다 (기억으로 쓴 숫자가 틀리기 쉽다).
     "초안에 빠짐?"은 변수 이름(list2 등)이나 생략한 설명문일 수 있으니 확인만 한다.
     묶음을 나눠 가져왔으면 fetched 파일마다 그 묶음의 초안으로 대조한다.
5. **검토 받기**: 사용자에게 표로 보여준다 (externalId, 제목, summary, constraints, 새 태그).
   **사용자가 승인하기 전에는 DB 에 넣지 않는다.** 고쳐 달라고 하면 초안을 고치고 다시 보여준다.
6. **넣기**: `node --env-file=.env.dev scripts/problems.mjs upsert <스크래치패드>/problems-drafts.json`
   - 하나라도 형식이 틀리면 아무것도 넣지 않고 에러를 낸다. 고쳐서 다시 실행한다.
   - 새 문제는 전부 넣고, 있는 문제는 title·url·meta·summary·constraints 만 바꾼다
     (spice, tags 는 서비스가 정하는 값이라 덮어쓰지 않는다).
7. **정리·보고**: 스크래치패드의 fetched·drafts 파일을 지운다. created/updated 개수와 빠진 문제(이유)를 알린다.

## 알아둘 것

- 리트코드는 사이트가 쓰는 GraphQL, 프로그래머스는 문제 페이지 HTML 을 읽는다. 공식 API 가 아니라
  형식이 바뀌면 fetch 가 `error` 를 낸다. 그때는 `scripts/problems.mjs` 의 파서를 고친다.
- 리트코드 태그 → 한국어 이름, 프로그래머스 분류 → 태그 매핑은 `scripts/problems.mjs` 의
  `TAG_NAMES`, `PG_CATEGORY_TAGS` 에 있다. 새 태그 이름을 정했으면 거기에도 추가한다.
- 맵기(spice) 초기값: 리트코드 Easy 1 / Medium 3 / Hard 5, 프로그래머스 레벨(0은 1).
