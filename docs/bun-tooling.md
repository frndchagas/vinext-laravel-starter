# Ferramentas Bun

O desenvolvimento, o CI e as imagens que já usam Bun estão fixados na versão 1.5.0. Instale as dependências com `bun install --frozen-lockfile`.

`bun run format` e `bun run format:check` usam o formatador nativo `bun fmt --no-script`, com as opções existentes em `apps/web/.oxfmtrc.json`. O Oxfmt deixou de ser uma dependência de desenvolvimento. A geração do cliente também usa `bun fmt --no-script --print-width 100`; os arquivos gerados continuam sendo produzidos pelos scripts de contratos.

`bun run lint` em `apps/web` usa o linter nativo `bun lint --no-script --type-aware --max-warnings=0 .`, lendo `apps/web/.oxlintrc.json`. `oxlint` e `oxlint-tsgolint` deixaram de ser dependências de desenvolvimento; `@shadcn/lint` continua instalado porque `.oxlintrc.json` o declara em `jsPlugins`.

`bun run typecheck` usa `bun check --no-script` nos workspaces TypeScript. A opção impede que um script chamado `check` substitua a checagem de tipos. O TypeScript continua instalado para as ferramentas de geração e o editor.

`bun test` executa todos os testes JavaScript e TypeScript do repositório: scripts, contratos, `packages/api-client` e `apps/web`. Em `apps/web`, `bunfig.toml` configura `environment = "jsdom"`, `preload = ["./test/setup.ts"]` (com `@testing-library/jest-dom/matchers`, restauração automática de mocks e `Bun.plugin` para os aliases `next/link` e `next/navigation`) e ignora `e2e/**` e `e2e-production/**`. O script `test` roda `bun test --parallel`, garantindo isolamento por arquivo. O Vitest deixou de ser dependência do repositório.

O build de produção do frontend (`vinext check && bun --bun vite build`) e os estágios `build` e `runtime` de `infra/docker/web/Dockerfile` executam em `oven/bun:1.5.0-alpine`, servindo `dist/standalone/server.js` como usuário não-root `bun` com `HEALTHCHECK` usando `fetch(..., { proxy: false })`.

Consulte as [notas do Bun 1.5.0](https://bun.com/blog/bun-v1.5.0), a [documentação do formatador](https://bun.com/docs/format) e a [documentação do linter](https://bun.com/docs/lint).
