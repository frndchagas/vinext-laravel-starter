# Development

## Repository rules

`AGENTS.md` is the canonical instruction file for people and coding agents. The files under each application add only local rules. `CLAUDE.md` imports the corresponding `AGENTS.md` so Claude Code reads the same source.

Laravel owns identity, authorization, persisted domain state, queues and broadcasts. Vinext owns presentation. Components use the generated client for Laravel application requests.

## Commands

`package.json` is the executable source of truth. The main commands are:

| Command                           | Purpose                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| `bun run bootstrap`               | Install locked dependencies, start infrastructure, migrate and seed canonical roles |
| `bun run dev`                     | Start Caddy dependencies plus Vinext, Laravel, Horizon and Reverb                   |
| `bun run check`                   | Format check, lint, types, unit tests and Vinext build                              |
| `bun run contracts:check`         | Validate contracts and detect generated HTTP or realtime drift                      |
| `bun run audit`                   | Check deduplication and dependency advisories                                       |
| `bun run test:e2e`                | Run the browser journeys against the development stack                              |
| `bun run test:production:browser` | Exercise the standalone containers in Chromium                                      |

Bun 1.4 runs independent workspace scripts in parallel. Contract generation stays sequential because TypeSpec writes the OpenAPI input consumed by Orval.

## Contract workflow

Public application HTTP changes start in `contracts/http/main.tsp`:

```text
TypeSpec -> OpenAPI 3.1 -> Orval -> Fetch client, Query hooks, Zod and MSW
```

The client validates documented responses with generated Zod schemas in development and tests. An invalid payload fails at the HTTP boundary with the operation, status and field path. Production does not parse responses. Infrastructure may call contracted endpoints directly, as the session fetcher does for Sanctum CSRF; Echo broadcasting authorization remains outside the generated client.

TypeSpec 1.17 emits `additionalProperties` for plain dictionaries. Before comparing contracts, the oasdiff job normalizes a pair of component schemas only when both contain `type: object` and a dictionary keyword with identical value constraints. Removed or changed constraints and composed schemas stay unchanged. Run `bun test contracts/http/openapi-compat.test.mjs` to verify equivalent dictionaries and breaking changes against the same oasdiff Docker image used by CI. Generated artifacts retain the emitter's original output.

Realtime messages start in `contracts/realtime/asyncapi.yaml`. The official parser validates and dereferences the document before the local generator writes every named TypeScript schema and a committed manifest. The current contract contains the private User connectivity channel and no application messages. Add PHP conformance tests for channel authorization and payloads with new messages.

## Quality gates

GitHub Actions always runs the fast verification, dependency and secret checks on pull requests. Changed paths select the integration and expensive smoke jobs. Pushes to `main`, nightly schedules and manual pre-release runs execute the complete suite:

- verification on PHP 8.5 with frozen installs, workflow and shell lint, contracts and the standard gate;
- integration tests on PHP 8.3 and 8.5 against PostgreSQL and Redis;
- serial Chromium E2E for auth, mail, Account settings, User administration and private channels;
- a fresh source snapshot with isolated ports, migrations, contracts, build and proxy smoke tests;
- the flattened consumer Template installed through the real Laravel Installer, followed by its consumer and production gates;
- production image builds followed by migrations, readiness, canonical-host checks, a Chromium session over standalone Node/Caddy/Reverb and a PostgreSQL restore round-trip;
- Trivy scans fixable high and critical OS vulnerabilities in the application, proxy, Redis and PostgreSQL runtime images (plus PostgreSQL's bundled `gosu` binary) when Docker inputs change and on every complete run, while application library advisories stay in `dependency-audit.yml`;
- Gitleaks, dependency review and OpenAPI breaking-change detection;
- GitHub CodeQL default setup outside the repository workflow.

Lefthook is intentionally smaller. Pre-commit runs format checks and uses Gitleaks when installed; pre-push runs `bun run check`. Contracts, audit and E2E remain explicit local commands and CI gates.

Tests never call a real external provider. The starter has no AI provider in the current release.

### Transitive security overrides

The root overrides pin `@modelcontextprotocol/sdk` to 1.32.1 for [GHSA-6qxp-vccf-f47h](https://github.com/advisories/GHSA-6qxp-vccf-f47h) and `fflate` to 0.7.5 for [GHSA-px8p-9vwx-vf98](https://github.com/advisories/GHSA-px8p-9vwx-vf98). The SDK is a dependency of shadcn and an optional Orval peer; the application does not implement an MCP OAuth client. `fflate` comes through the Vinext image-rendering dependencies. Keep it on the patched 0.7.x line while those dependencies pin 0.7.3. Remove each override when its parent dependencies resolve a patched version without it, then validate a frozen install, audit, contract generation and production build in both the source and generated application.

### Dependency audit

`bun run audit` checks that the lockfile is deduplicated, runs the native Bun audit without an ignore list and then `composer audit --locked`. High and critical findings block; low and moderate findings are listed without failing. Unknown audit formats fail closed.

In GitHub Actions, `.github/workflows/dependency-audit.yml` runs `bun run audit` daily and on dependency-file pushes to `main`, opening or updating a single `Dependency audit` issue and closing it once the audit passes. Keeping advisories out of `ci.yml` prevents newly disclosed upstream advisories from blocking unrelated pull requests.

The local `braces@3.0.3` patch and its expiring audit exception were removed on 29 October 2026. GitHub withdrew [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) on 23 October 2026, and `bun audit` no longer reports it. Applications generated before this change keep a mitigation that expires at 2026-11-05 00:00 UTC; remove it the same way before that date.

Dependabot checks Bun, Composer, GitHub Actions and every Dockerfile or Compose manifest each week. Major updates remain manual. Minor updates to PHP, Go, Composer, Bun and Caddy also require a coordinated change; other Docker minor and patch updates must pass the production gate.

## Frontend baseline

The web app uses shadcn/ui components with Base UI primitives and Tailwind CSS through PostCSS. Do not mix primitive systems in one interaction surface.

Vinext 1.4.7 and `@vitejs/plugin-rsc` 0.5.39 are pinned together. The plugin binds encrypted Server Action captures to their action ID; Vinext requires plugin 0.5.37 or newer. Keep the pair coordinated even when the application has no Server Actions. See the [upstream security advisory](https://github.com/cloudflare/vinext/security/advisories/GHSA-8969-277p-8rrm).

The experimental React Compiler runs through Oxc. Bun installs dependencies and runs workspace scripts; the Vite production build runs on Node 24 locally and in the web image builder. Every Vinext update must pass `vinext check`, production build and E2E.

The Laravel-root distribution excludes `apps/web` from Pint's directory traversal. Oxfmt owns frontend formatting, and the web build can replace its output while the PHP check runs. Laravel source files remain covered by Pint.

Vitest and Testing Library cover fast component behavior. Playwright covers browser integration and runs axe WCAG A/AA checks on authenticated screens.

## Generated and runtime files

Do not commit `.env`, credentials, logs, build output, Playwright reports or generated runtime state. OpenAPI, `contracts/realtime/generated` and `packages/api-client/src/generated` are deterministic contract artifacts and must be committed with their source change.

Architecture changes require an ADR. Domain language changes require an update to `CONTEXT.md`.

## Validate an uncommitted snapshot

Template and distribution smokes archive `HEAD` by default. To include local changes without changing the branch or real Git index, create an immutable tree with a temporary index:

```bash
smoke_index=$(mktemp)
rm "$smoke_index"
GIT_INDEX_FILE="$smoke_index" git read-tree HEAD
GIT_INDEX_FILE="$smoke_index" git add -A
smoke_tree=$(GIT_INDEX_FILE="$smoke_index" git write-tree)
rm "$smoke_index"
SMOKE_SOURCE_REF="$smoke_tree" bun run test:template
SMOKE_SOURCE_REF="$smoke_tree" bun run test:distribution
```

The distribution builder rejects this override when release provenance variables are set. Local smoke output keeps its `development` provenance.

Bun 1.4.3 is pinned in the workspace, CI and web image. Node types follow the production Node 24 runtime. The scoped Undici override keeps Scalar contract tooling on the patched 7.x release while jsdom uses 8.x. Recheck that override when upgrading Scalar.
