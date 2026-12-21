# Development

## Repository rules

`AGENTS.md` is the canonical instruction file for people and coding agents. `CLAUDE.md` imports it so Claude Code reads the same source. The web application adds only its local rules.

Laravel owns identity, authorization, persisted domain state, queues and broadcasts. Vinext owns presentation. Components use the generated client for Laravel application requests.

## Commands

`package.json` is the executable source of truth.

| Command                           | Purpose                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| `bun run bootstrap`               | Install locked dependencies, start infrastructure, migrate and seed canonical roles |
| `bun run dev`                     | Start Caddy dependencies plus Vinext, Laravel, Horizon and Reverb                   |
| `bun run check`                   | Format check, lint, types, unit tests and Vinext build                              |
| `bun run contracts:check`         | Validate contracts and detect generated HTTP or realtime drift                      |
| `bun run audit`                   | Check deduplication and dependency advisories                                       |
| `bun run test:e2e`                | Run browser journeys against the development stack                                  |
| `bun run test:production`         | Build and exercise the production containers                                        |
| `bun run test:production:browser` | Exercise the standalone containers in Chromium                                      |

Bun 1.5 runs independent workspace scripts in parallel. Contract generation stays sequential because TypeSpec writes the OpenAPI input consumed by Orval.

## Contract workflow

Public application HTTP changes start in `contracts/http/main.tsp`:

```text
TypeSpec -> OpenAPI 3.1 -> Orval -> Fetch client, Query hooks, Zod and MSW
```

The client validates documented responses with generated Zod schemas in development and tests. An invalid payload fails at the HTTP boundary with the operation, status and field path. Production does not parse responses. Infrastructure may call contracted endpoints directly, as the session fetcher does for Sanctum CSRF; Echo broadcasting authorization remains outside the generated client.

TypeSpec remains pinned to 1.16.0. Version 1.17 changes dictionary emission from `unevaluatedProperties` to `additionalProperties`, which the starter's compatibility check reports as a breaking response change. Revisit this pin when the check can verify the equivalent dictionary constraints.

Realtime messages start in `contracts/realtime/asyncapi.yaml`. The official parser validates and dereferences the document before the local generator writes every named TypeScript schema and a committed manifest. PHP tests require matching event fixtures, authorized private channels and payloads for every operation message.

## Included CI

The included GitHub Actions CI workflow installs locked Bun and Composer dependencies, lints its workflows and shell scripts, validates contract drift and runs `bun run check`. Dependency audits run separately in `.github/workflows/dependency-audit.yml` so new upstream advisories open or update an issue instead of blocking unrelated pull requests. Dependabot covers Bun, Composer, GitHub Actions and Docker inputs.

E2E, production topology, image scanning, CodeQL and OpenAPI compatibility checks remain available building blocks, but this snapshot does not claim that its consumer CI runs them. Add the gates that match the product risk and branch protection policy. Tests must not call a real external provider.

Lefthook is intentionally smaller. Pre-commit runs format checks and uses Gitleaks when installed; pre-push runs `bun run check`. Contracts, audit, E2E and production remain explicit local commands.

### Transitive security overrides

The root overrides pin `@modelcontextprotocol/sdk` to 1.32.1 for [GHSA-6qxp-vccf-f47h](https://github.com/advisories/GHSA-6qxp-vccf-f47h) and `fflate` to 0.7.5 for [GHSA-px8p-9vwx-vf98](https://github.com/advisories/GHSA-px8p-9vwx-vf98). The SDK is a dependency of shadcn and an optional Orval peer; the application does not implement an MCP OAuth client. `fflate` comes through the Vinext image-rendering dependencies. Keep it on the patched 0.7.x line while those dependencies pin 0.7.3. Remove each override when its parent dependencies resolve a patched version without it, then validate a frozen install, audit, contract generation and production build.

### Dependency audit

`bun run audit` checks that the lockfile is deduplicated, runs the native Bun audit without an ignore list and then `composer audit --locked`. High and critical findings block; low and moderate findings are listed without failing. Unknown audit formats fail closed. `.github/workflows/dependency-audit.yml` runs this check daily and on dependency-file pushes to `main`, tracking findings in a single GitHub issue.

## Frontend baseline

The web app uses shadcn/ui components with Base UI primitives and Tailwind CSS through PostCSS. Do not mix primitive systems in one interaction surface.

Vinext 1.4.9 and `@vitejs/plugin-rsc` 0.5.41 are pinned together. The plugin binds encrypted Server Action captures to their action ID; Vinext requires plugin 0.5.37 or newer. Keep the pair coordinated even when the application has no Server Actions. See the [upstream security advisory](https://github.com/cloudflare/vinext/security/advisories/GHSA-8969-277p-8rrm).

The experimental React Compiler runs through Oxc. Bun 1.5.0 installs dependencies, runs workspace scripts, builds the Vite production bundle and serves the standalone web image. Every Vinext update must pass `vinext check`, production build and E2E.

Pint excludes `apps/web` from directory traversal. Oxfmt owns frontend formatting, and the web build can replace its output while the PHP check runs. Laravel source files remain covered by Pint.

`bun test` (with `jsdom`) and Testing Library cover fast component behavior. Playwright covers browser integration and runs axe WCAG A/AA checks on authenticated screens.

## Generated and runtime files

Do not commit `.env`, credentials, logs, build output, Playwright reports or generated runtime state. OpenAPI, `contracts/realtime/generated` and `packages/api-client/src/generated` are deterministic contract artifacts and must be committed with their source change.

Update the relevant guide when architecture changes. Update `CONTEXT.md` when domain language changes.
