# Ferramentas Bun

O desenvolvimento, o CI e as imagens que já usam Bun estão fixados na versão 1.5.0. Instale as dependências com `bun install --frozen-lockfile`.

`bun run format` e `bun run format:check` usam o formatador nativo `bun fmt --no-script`, com as opções existentes em `apps/web/.oxfmtrc.json`. O Oxfmt deixou de ser uma dependência de desenvolvimento. A geração do cliente também usa `bun fmt --no-script --print-width 100`; os arquivos gerados continuam sendo produzidos pelos scripts de contratos.

`bun run lint` em `apps/web` usa o linter nativo `bun lint --no-script --type-aware --max-warnings=0 .`, lendo `apps/web/.oxlintrc.json`. `oxlint` e `oxlint-tsgolint` deixaram de ser dependências de desenvolvimento; `@shadcn/lint` continua instalado porque `.oxlintrc.json` o declara em `jsPlugins`.

`bun run typecheck` usa `bun check --no-script` nos workspaces TypeScript. A opção impede que um script chamado `check` substitua a checagem de tipos. O TypeScript continua instalado para as ferramentas de geração e o editor.

Os testes JavaScript e TypeScript do repositório rodam no runner nativo `bun test`: use `bun run --filter web test` para a suíte do frontend (carregando `apps/web/bunfig.toml` com `environment = "jsdom"`, `preload = ["./test/setup.ts"]`, `@testing-library/jest-dom/matchers`, restauração automática de mocks, `Bun.plugin` para os aliases `next/link` e `next/navigation`, e exclusão de `e2e/**` e `e2e-production/**`, via `bun test --parallel`), `bun run --filter @vinext-laravel-starter/api-client test` para o cliente API e `bun test scripts/*.test.mjs contracts/http/generate-operations.test.mjs contracts/realtime/generate.test.mjs` para scripts e contratos da raiz. O Vitest deixou de ser dependência do repositório.

O build de produção do frontend (`vinext check && bun --bun vite build`) e os estágios `build` e `runtime` de `infra/docker/web/Dockerfile` executam em `oven/bun:1.5.0-alpine`, servindo `dist/standalone/server.js` como usuário não-root `bun` com `HEALTHCHECK` usando `fetch(..., { proxy: false, signal: AbortSignal.timeout(4000) })` e diagnóstico explícito em `stderr`.

Consulte as [notas do Bun 1.5.0](https://bun.com/blog/bun-v1.5.0), a [documentação do formatador](https://bun.com/docs/format) e a [documentação do linter](https://bun.com/docs/lint).
