#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
# Blue-Green 무중단 배포 스크립트 (GHCR 이미지 기반)
#
# 이미지는 GitHub Actions 가 빌드해 GHCR 에 올린다. 이 스크립트는 빌드하지 않고 pull 해서 배포한다.
#
# 흐름:
#   0) 이미지 pull 후 revision 라벨 확인. 현재 활성 색과 같으면 종료 (--force 로 무시)
#   1) 현재 활성 색 파악 (docker/nginx/active/upstream.conf)
#   2) 인프라(db/redis/nginx) 설정 변경 반영 + DB 마이그레이션 (prisma migrate deploy)
#        .env.prod 의 REDIS_PASSWORD 등이 바뀌었으면 해당 컨테이너를 다시 만든다 (바뀐 게 없으면 그대로)
#        ★ 이전 색이 아직 트래픽을 받는 중에 적용된다. 마이그레이션은 이전 버전과도 호환되게 짤 것
#          (컬럼 삭제·이름 변경은 두 번에 나눠 배포)
#   3) 반대 색을 새 이미지로 기동
#   4) 새 색 헬스체크 (모든 replica healthy). 실패 → 새 색 종료, 현재 색 유지
#   5) upstream.conf 를 새 색으로 바꾸고 nginx reload (무중단 전환)
#   6) 스모크 테스트 (nginx 통해 /health). 실패 → 이전 색으로 되돌림
#   7) 이전 색 정지 (삭제 아님 — 즉시 롤백 대비)
#   8) dangling 이미지 정리
#
# ★ 이 스크립트와 compose.yaml, nginx 설정은 서버의 git 체크아웃에 있는 것을 쓴다.
#   GitHub Actions 가 배포 전에 git pull 을 해 준다. 수동 실행 때는 직접 pull 할 것.
# ★ GHCR 이 비공개면 서버에서 docker login ghcr.io 가 되어 있어야 한다.
#
# [롤백]
#   A) 즉시 롤백 — 직전 색 컨테이너가 stop 상태로 남아 있을 때 (직전 1버전)
#      (blue 활성 → green 복귀 예시. 반대면 색을 바꿔서)
#      docker compose --env-file .env.prod --profile green start backend_green
#      docker compose --env-file .env.prod --profile green ps          # healthy 확인
#      echo 'set $upstream backend_green:3000;' > docker/nginx/active/upstream.conf
#      docker compose --env-file .env.prod exec nginx nginx -s reload
#      docker compose --env-file .env.prod stop backend_blue
#      ※ DB 마이그레이션은 되돌리지 않는다.
#
#   B) 과거 버전으로 재배포
#      ./scripts/deploy.sh --tag sha-<이전 커밋 7자리>
#
# ─────────────────────────────────────────────────────────────
# 실행 방법
#
#   ./scripts/deploy.sh [옵션]
#
#   옵션:
#     --tag <태그>   배포할 이미지 태그. 생략하면 main
#                    sha-a1b2c3d 처럼 커밋 태그를 주면 그 버전을 배포 (롤백/수동 배포)
#     --force        실행 중인 버전과 같아도 다시 배포
#     -h, --help     이 도움말 출력
#
#   최초 실행(nginx 가 없을 때)은 버전 비교 없이 db/redis → 마이그레이션 → blue + nginx 를 띄운다.
#   env 파일은 .env.prod 고정이다 (compose.yaml 의 include 도 .env.prod 를 읽는다).
# ─────────────────────────────────────────────────────────────
set -euo pipefail

cd "$(dirname "$0")/.."

IMAGE_REPO="ghcr.io/hyeongu01/algo-route-be-nestjs"
REVISION_LABEL="org.opencontainers.image.revision"
ENV_FILE=".env.prod"
IMAGE_TAG="main"
FORCE=0

usage() {
  sed -n '/^# 실행 방법/,/^# ──/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//'
}

while [ $# -gt 0 ]; do
  case "$1" in
    --tag)
      [ $# -ge 2 ] || { echo "--tag 에 값이 필요합니다." >&2; exit 2; }
      IMAGE_TAG="$2"; shift 2 ;;
    --tag=*) IMAGE_TAG="${1#*=}"; shift ;;
    --force) FORCE=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "알 수 없는 옵션: $1  (도움말: ./scripts/deploy.sh --help)" >&2; exit 2 ;;
  esac
done

[ -n "$IMAGE_TAG" ] || { echo "--tag 값이 비어 있습니다." >&2; exit 2; }

# compose.yaml 이 이미지 태그를 ${IMAGE_TAG} 로 참조한다.
export IMAGE_TAG

ACTIVE_FILE="./docker/nginx/active/upstream.conf"
NGINX_SVC="nginx"
SMOKE_URL="http://localhost:8080/health"
HEALTH_TIMEOUT=90
POLL_INTERVAL=3

COMPOSE="docker compose --env-file $ENV_FILE"
IMAGE_REF="$IMAGE_REPO:$IMAGE_TAG"

log()  { printf '\033[1;34m[deploy]\033[0m %s\n' "$*"; }
err()  { printf '\033[1;31m[deploy:error]\033[0m %s\n' "$*" >&2; }
warn() { printf '\033[1;33m[deploy:warn]\033[0m %s\n' "$*" >&2; }

# 색 → compose profile 인자 (blue 는 profile 없음)
profile_args() { [ "$1" = "green" ] && printf -- '--profile green' || printf ''; }

image_revision() {
  docker image inspect --format "{{index .Config.Labels \"$REVISION_LABEL\"}}" "$1" 2>/dev/null || true
}
container_revision() {
  docker inspect --format "{{index .Config.Labels \"$REVISION_LABEL\"}}" "$1" 2>/dev/null || true
}

# 서비스의 모든 replica 가 healthy 가 될 때까지 기다린다.
wait_for_health() {
  local service="$1" profile="$2" elapsed=0 ids total healthy status
  log "$service 헬스체크 대기 (최대 ${HEALTH_TIMEOUT}s)..."
  while :; do
    # shellcheck disable=SC2086
    ids=$($COMPOSE $profile ps -q "$service")
    total=0; healthy=0
    for id in $ids; do
      total=$((total + 1))
      status=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id" 2>/dev/null || echo none)
      [ "$status" = "healthy" ] && healthy=$((healthy + 1))
    done
    log "  healthy ${healthy}/${total}"
    if [ "$total" -gt 0 ] && [ "$healthy" -eq "$total" ]; then
      log "✅ $service 전체 healthy"
      return 0
    fi
    if [ "$elapsed" -ge "$HEALTH_TIMEOUT" ]; then
      err "$service 헬스체크 실패"
      return 1
    fi
    sleep "$POLL_INTERVAL"
    elapsed=$((elapsed + POLL_INTERVAL))
  done
}

# 헬스체크 실패 원인을 보이도록 컨테이너 상태와 최근 로그를 출력한다. (환경변수 검증 실패 등)
dump_failure() {
  local service="$1" profile="$2"
  err "$service 컨테이너 상태:"
  # shellcheck disable=SC2086
  $COMPOSE $profile ps -a "$service" >&2 || true
  err "$service 최근 로그:"
  # shellcheck disable=SC2086
  $COMPOSE $profile logs --no-color --tail 80 "$service" >&2 || true
}

migrate() {
  log "DB 마이그레이션 (prisma migrate deploy)..."
  # depends_on 으로 db/redis 가 healthy 가 될 때까지 기다린 뒤 실행된다.
  if ! $COMPOSE --profile tools run --rm migrate; then
    err "마이그레이션 실패 → 배포 중단"
    return 1
  fi
}

smoke_test() {
  log "스모크 테스트 ($SMOKE_URL)..."
  curl -fsS -m 5 "$SMOKE_URL" > /dev/null
}

[ -f "$ENV_FILE" ] || { err "env 파일 $ENV_FILE 이 없습니다. (.env.example 참고)"; exit 1; }

# ── 0) 이미지 pull + 새 버전 여부 확인 ─────────────────────────
log "이미지 pull: $IMAGE_REF"
if ! docker pull "$IMAGE_REF"; then
  if docker image inspect "$IMAGE_REF" >/dev/null 2>&1; then
    warn "pull 실패, 로컬에 있는 이미지로 진행합니다: $IMAGE_REF"
  else
    err "이미지를 받지 못했습니다: $IMAGE_REF  (태그 / GHCR 로그인 / 빌드 완료 여부 확인)"
    exit 1
  fi
fi
NEW_REV=$(image_revision "$IMAGE_REF")
log "대상 버전: tag=$IMAGE_TAG revision=${NEW_REV:-unknown}"

# ── 최초 기동 ─────────────────────────────────────────────────
if [ -z "$($COMPOSE ps -q "$NGINX_SVC")" ]; then
  log "실행 중인 nginx 가 없음 → 최초 기동 (blue)"
  mkdir -p "$(dirname "$ACTIVE_FILE")"
  printf 'set $upstream backend_blue:3000;\n' > "$ACTIVE_FILE"

  migrate || exit 1
  $COMPOSE up -d
  if ! wait_for_health "backend_blue" ""; then
    dump_failure "backend_blue" ""
    err "최초 기동 실패 (컨테이너는 남겨 둠: $COMPOSE logs -f backend_blue)"
    exit 1
  fi
  sleep 2
  smoke_test || { err "최초 기동 스모크 테스트 실패"; exit 1; }
  log "🎉 최초 기동 성공: blue 활성 ($IMAGE_TAG)"
  exit 0
fi

# ── 1) 현재 활성 색 파악 ──────────────────────────────────────
if [ ! -f "$ACTIVE_FILE" ]; then
  err "$ACTIVE_FILE 가 없습니다. 활성 색에 맞춰 'set \$upstream backend_blue:3000;' 처럼 만든 뒤 다시 실행하세요."
  exit 1
fi

if grep -q backend_green "$ACTIVE_FILE"; then
  CURRENT=green; NEXT=blue
else
  CURRENT=blue;  NEXT=green
fi
CUR_SVC="backend_$CURRENT"
NEXT_SVC="backend_$NEXT"
CUR_PROFILE=$(profile_args "$CURRENT")
NEXT_PROFILE=$(profile_args "$NEXT")

# shellcheck disable=SC2086
CUR_ID=$($COMPOSE $CUR_PROFILE ps -q "$CUR_SVC" | head -n1)
CUR_REV=""
[ -n "$CUR_ID" ] && CUR_REV=$(container_revision "$CUR_ID")
log "현재 활성: $CURRENT (revision=${CUR_REV:-unknown})"

if [ "$FORCE" -ne 1 ] && [ -n "$NEW_REV" ] && [ "$NEW_REV" = "$CUR_REV" ]; then
  log "이미 같은 버전(${NEW_REV:0:7})이 배포되어 있음 → 변경 없음 (다시 배포하려면 --force)"
  exit 0
fi

log "현재 활성: $CURRENT  →  새로 배포: $NEXT ($IMAGE_TAG)"

# ── 2) 인프라 설정 반영 + DB 마이그레이션 ─────────────────────
# .env.prod 의 POSTGRES_* / REDIS_PASSWORD 나 compose 설정이 바뀌었으면 db/redis/nginx 를 다시 만든다.
# 바뀐 게 없으면 아무것도 하지 않는다. (다시 만들 때는 몇 초간 해당 서비스가 끊긴다)
log "인프라(db, redis, nginx) 설정 반영..."
$COMPOSE up -d --wait db redis nginx

migrate || exit 1

# ── 3) 새 색 기동 ─────────────────────────────────────────────
log "$NEXT_SVC 기동..."
# shellcheck disable=SC2086
$COMPOSE $NEXT_PROFILE up -d --force-recreate --no-deps "$NEXT_SVC"

# ── 4) 새 색 헬스체크 (전환 전!) ──────────────────────────────
if ! wait_for_health "$NEXT_SVC" "$NEXT_PROFILE"; then
  err "$NEXT_SVC 헬스체크 실패 → 배포 취소 ($CURRENT 유지)"
  dump_failure "$NEXT_SVC" "$NEXT_PROFILE"
  # shellcheck disable=SC2086
  $COMPOSE $NEXT_PROFILE rm -sf "$NEXT_SVC" || true
  exit 1
fi

# ── 5) upstream 전환 + nginx reload ───────────────────────────
log "upstream → $NEXT_SVC 로 전환, nginx reload"
printf 'set $upstream %s:3000;\n' "$NEXT_SVC" > "$ACTIVE_FILE"
$COMPOSE exec -T "$NGINX_SVC" nginx -s reload
sleep 2

# ── 6) 스모크 테스트 ──────────────────────────────────────────
if ! smoke_test; then
  err "스모크 테스트 실패 → $CURRENT 로 되돌림"
  printf 'set $upstream %s:3000;\n' "$CUR_SVC" > "$ACTIVE_FILE"
  $COMPOSE exec -T "$NGINX_SVC" nginx -s reload
  # shellcheck disable=SC2086
  $COMPOSE $NEXT_PROFILE rm -sf "$NEXT_SVC" || true
  err "롤백 완료. $CURRENT 가 다시 활성."
  exit 1
fi
log "✅ 스모크 테스트 통과"

# ── 7) 이전 색 정지 (rm 아님: 즉시 롤백 대비) ──────────────────
log "이전 색 $CUR_SVC 정지"
# shellcheck disable=SC2086
$COMPOSE $CUR_PROFILE stop "$CUR_SVC" || true

# ── 8) 이미지 정리 ────────────────────────────────────────────
docker image prune -f || true

log "🎉 무중단 배포 성공: $CURRENT → $NEXT ($IMAGE_TAG, revision=${NEW_REV:0:7})"
