# Deployment

The production reference runs one public Caddy service with separate containers for Vinext, Laravel, Horizon, the scheduler and Reverb. PostgreSQL and Redis keep persistent volumes. Laravel migrations run once before application services start. The scheduler records Horizon metrics every five minutes and prunes failed jobs after seven days.

## Environment

Copy the example only for local inspection. In Coolify, create the variables through the environment editor instead of committing a file.

```bash
cp .env.production.example .env.production
```

Set unique values for `APP_KEY`, `POSTGRES_PASSWORD`, `REVERB_APP_KEY` and `REVERB_APP_SECRET`. `APP_URL` includes the public scheme and host. `APP_HOST` contains only the host, plus a port when the public URL uses one.

`REVERB_ALLOWED_ORIGINS` is a comma-separated hostname list without ports. It defaults to `APP_HOST`, which is sufficient for regular HTTPS domains; set it explicitly when `APP_HOST` contains a development or smoke-test port.

Set `APP_DESCRIPTION` for metadata and keep `APP_INDEXABLE=false` on previews or private products. Only the public root page becomes indexable when the flag is true; authenticated routes stay out of search results. `APP_REPOSITORY_URL` and `APP_SOCIAL_IMAGE` are optional and empty in generated applications. Relative social-image paths become absolute through `APP_URL`.

`LEGACY_APP_HOST` is optional. Set it to one previous hostname to return a permanent redirect to `APP_URL`; the proxy preserves the path and query. Leave it unset when no redirect is needed.

The example logs mail instead of sending it. Configure a real SMTP provider, including `MAIL_SCHEME`, before exposing registration or password reset to users. Password reset is part of the default authentication surface. Public registration defaults to disabled and requires `FEATURE_REGISTRATION=true`.

`/up` proves that Laravel can serve a request. `/ready` also checks the configured database and cache. Both endpoints are stateless and do not issue session or CSRF cookies. Use `/ready` to decide whether a deployment should receive traffic; do not restart PHP merely because an external dependency is temporarily unavailable.

## Local production smoke

The automated smoke builds every image and starts the full production topology. It applies migrations, verifies readiness and identity, checks scheduled maintenance commands and restores a PostgreSQL backup into a new database:

```bash
bunx playwright install chromium # first browser run only
bun run test:production
bun run test:production:browser
```

The first command exercises HTTP and database recovery. The browser variant also proves SSR before hydration, RSC navigation to Account settings without reload and private Reverb authorization. Both use a separate Compose project and delete their containers and volumes when they exit. Background-job and domain-event behavior need coverage when an application adds those features.

Vinext 1.2.0 uses a new cache namespace, so an upgrade starts with cold entries. If an application adds Server Actions, do not mix pre-1.2.0 and 1.2.0 instances behind one origin: encrypted captures from the older RSC plugin are incompatible with 0.5.37. Finish restricted staging validation before authorizing a production rollout.

## Coolify

Create a Docker Compose application from the public repository and select `compose.coolify.yaml`. Assign a domain to the `proxy` service on port `8080`. Keep PostgreSQL and Redis private. The Coolify-specific file excludes the one-time migration container from aggregate health checks and is generated from the production Compose file with `bun run coolify:build`.

Add every variable from `.env.production.example`. Do not expose the internal API, Reverb, PostgreSQL or Redis ports. Configure the service health path as `/ready` with expected status `200`. Container liveness checks continue to use `/up`.

Deploys run migrations before starting the application services. Prefer backward-compatible migrations when old application processes may still be running.

## Removing the Tasks example from an existing database

Migration `2026_10_21_230000_remove_task_example_tables` drops `tasks` and `idempotency_keys`, including their records. Back up the database, finish any queued example jobs using the previous code and stop the old workers before deploying this change. Fresh installations require no special preparation.

The migration's rollback restores empty tables. Restoring the previous application with its example data requires the matching database backup. Other identity and Account tables are preserved.

## PostgreSQL backup and restore

The scripts use the `postgres` service from the active Compose project. They create custom-format dumps without ownership or privilege statements. A restore always targets a new database and refuses to replace the configured application database.

```bash
export COMPOSE_FILE=compose.production.yaml
install -d -m 700 ../vinext-backups
POSTGRES_ENV_FILE=.env.production bun run db:backup -- ../vinext-backups/before-migration.dump
POSTGRES_ENV_FILE=.env.production bun run db:restore -- ../vinext-backups/before-migration.dump starter_recovery
```

Keep the backup outside the repository with restrictive storage permissions. After restoration, point a temporary application instance at `starter_recovery`, run `/ready` and verify critical records before changing production traffic. Provider snapshots remain useful, but they do not replace a tested logical restore.

## Managed PostgreSQL and Redis

The API environment accepts `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `REDIS_HOST`, `REDIS_PORT` and `REDIS_PASSWORD`. In Coolify, set those values to the private managed-service endpoints. Then remove the embedded `postgres` and `redis` services and their `depends_on` entries from your deployment copy. Keep TLS, certificate and network settings required by the provider in that application-specific override. Use the provider's backup policy and periodically run the same `pg_restore` verification against an isolated database.

## Response headers

The production proxy rejects unknown Host authorities with `421`, while the optional legacy host redirects first. It sets CSP, HSTS, clickjacking, MIME-sniffing, referrer and browser-permission policies. CSP permits WebSockets only on `APP_HOST`; inline scripts and styles remain because the Vinext bootstrap requires them.

## Container scan policy

The canonical release CI scans every production image with Trivy and blocks fixable high and critical findings. The smoke build passes a new `APK_UPGRADE_CACHE_BUST` value on every run, so each image's `apk upgrade` step never comes from the layer cache and the scan sees Alpine fixes published after the last build. In each Dockerfile, slow steps such as the PHP extension and Caddy builds come before that upgrade, so they do come from the layer cache. The Caddy 2.11.9 proxy and PostgreSQL's `gosu` 1.19 binary are compiled with Go 1.26.12. This toolchain includes the standard-library fixes for [CVE-2026-78667](https://pkg.go.dev/vuln/GO-2026-6609) and [CVE-2026-97031](https://pkg.go.dev/vuln/GO-2026-6607). The proxy also requires `golang.org/x/net` 0.62.0, which includes the HTTP/2 CPU-exhaustion fix ([CVE-2026-78669](https://pkg.go.dev/vuln/GO-2026-6611)). Updating Alpine packages alone does not replace the Go standard library or modules embedded in these binaries; rebuild and scan the runtime images after changing either.

The PostgreSQL build verifies privilege dropping. Its OS packages and bundled binaries are scanned without vulnerability exceptions. The production Redis image uses the same pinned upstream Redis 7.4.12 base as development and integration tests, then applies available Alpine OS security updates with `apk upgrade --no-cache`. Its Redis binary, data directory and configuration stay unchanged; Trivy scans the resulting image.

Coolify recreates services in a regular Docker Compose deployment. This reference does not claim zero downtime. Roll back by selecting the previous source tag and redeploying it; do not roll back the database unless the migration has an explicit reversal plan.
