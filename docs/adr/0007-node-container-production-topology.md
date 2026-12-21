# ADR 0007: Standalone Bun container production topology

Status: accepted.
Implementation: complete.

The supported production reference runs Vinext in a standalone container behind Caddy, with separate Laravel API, Horizon, scheduler and Reverb processes backed by PostgreSQL and Redis. Both the `build` and `runtime` stages of `infra/docker/web/Dockerfile` run on `oven/bun:1.5.0-alpine` (migrated from Node 24 after verifying standalone SSR, read-only filesystem, non-root `bun` user and `HEALTHCHECK`). Dockerfiles, production Compose, a Coolify-specific entry file and a real-browser smoke over the standalone topology are part of the repository. Consumers build images from the source tag. Public images and attestations may be added after there is demand. Cloudflare Workers may be added later as a separate deployment variant.
