# syntax=docker/dockerfile:1

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

FROM deps AS builder
WORKDIR /app
# prisma generate 가 import 확장자를 tsconfig.json 에서 추론하므로 소스 전체를 먼저 복사
COPY . .
RUN npx prisma generate --config prisma7.config.ts
RUN npm run build

FROM deps AS pruned
RUN --mount=type=cache,target=/root/.npm npm prune --omit=dev

FROM node:24-alpine AS runner
WORKDIR /app
# prisma migrate deploy(스키마 엔진)가 openssl 을 쓴다
RUN apk add --no-cache openssl

ENV NODE_ENV=prod
COPY package.json package-lock.json ./
COPY --from=pruned /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
# WebpageModule 이 서빙하는 HTML (dist/module/webpage 기준 ../../../docs/html)
COPY --from=builder /app/docs/html ./docs/html
# migrate 서비스(prisma migrate deploy)용
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma7.config.ts ./

RUN chown -R node:node /app
USER node

HEALTHCHECK \
    --interval=10s \
    --timeout=3s \
    --retries=3 \
    --start-period=15s \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

EXPOSE 3000
CMD ["node", "dist/main.js"]
