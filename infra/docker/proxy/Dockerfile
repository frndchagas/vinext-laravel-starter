FROM golang:1.26.12-alpine3.24 AS build

WORKDIR /src

COPY infra/docker/proxy/build/go.mod infra/docker/proxy/build/go.sum ./

RUN go mod download

COPY infra/docker/proxy/build/main.go ./

RUN CGO_ENABLED=0 go build \
    -trimpath \
    -ldflags="-s -w -X github.com/caddyserver/caddy/v2.CustomVersion=$(go list -m -f '{{.Version}}' github.com/caddyserver/caddy/v2)" \
    -o /usr/bin/caddy \
    .

FROM alpine:3.25.0

# Before the package upgrade, which always runs again in the smoke build: a
# layer after it would never come from the build cache and Caddy would be
# compiled again on every run.
COPY --from=build /usr/bin/caddy /usr/bin/caddy
COPY infra/docker/proxy/Caddyfile /etc/caddy/Caddyfile

# The production smoke build passes a new value on every run, so this upgrade
# never comes from the build cache. Builds without it behave as before.
ARG APK_UPGRADE_CACHE_BUST
RUN apk upgrade --no-cache \
    && apk add --no-cache ca-certificates \
    && addgroup --system --gid 1000 caddy \
    && adduser --system --disabled-password --uid 1000 --ingroup caddy caddy

ENV XDG_CONFIG_HOME=/tmp/config \
    XDG_DATA_HOME=/tmp/data

USER caddy

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=5s --retries=6 \
    CMD wget --quiet --spider --header "Host: $APP_HOST" http://127.0.0.1:8080/up

CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
