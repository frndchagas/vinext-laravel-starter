FROM oven/bun:1.5.0-alpine AS build

WORKDIR /app

COPY package.json bun.lock ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY contracts/http/package.json ./contracts/http/package.json
COPY contracts/realtime/package.json ./contracts/realtime/package.json
COPY packages/api-client/package.json ./packages/api-client/package.json

RUN bun ci

COPY . .

ARG NEXT_PUBLIC_REVERB_APP_KEY
ENV NEXT_PUBLIC_REVERB_APP_KEY=$NEXT_PUBLIC_REVERB_APP_KEY

RUN bun run --filter web build

FROM oven/bun:1.5.0-alpine AS runtime

# The production smoke build passes a new value on every run, so this upgrade
# never comes from the build cache. Builds without it behave as before.
ARG APK_UPGRADE_CACHE_BUST
RUN apk upgrade --no-cache

ENV HOST=0.0.0.0 \
    NODE_ENV=production \
    PORT=3000

WORKDIR /app

COPY --from=build --chown=bun:bun /app/apps/web/dist/standalone ./

USER bun

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --retries=6 \
    CMD ["bun", "-e", "fetch(`http://127.0.0.1:${process.env.PORT ?? 3000}/`, { proxy: false }).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["bun", "server.js"]
