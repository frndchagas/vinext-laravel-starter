# Ferramentas Bun

O desenvolvimento, o CI e as imagens que já usam Bun estão fixados na versão 1.5.0. Instale as dependências com `bun install --frozen-lockfile`.

`bun run format` e `bun run format:check` usam o formatador nativo `bun fmt --no-script`, com as opções existentes em `apps/web/.oxfmtrc.json`. O Oxfmt deixou de ser uma dependência de desenvolvimento. A geração do cliente também usa `bun fmt --no-script --print-width 100`; os arquivos gerados continuam sendo produzidos pelos scripts de contratos.

`bun run lint` em `apps/web` usa o linter nativo `bun lint --no-script --type-aware --max-warnings=0 .`, lendo `apps/web/.oxlintrc.json`. `oxlint` e `oxlint-tsgolint` deixaram de ser dependências de desenvolvimento; `@shadcn/lint` continua instalado porque `.oxlintrc.json` o declara em `jsPlugins`.

`bun run typecheck` usa `bun check --no-script` nos workspaces TypeScript. A opção impede que um script chamado `check` substitua a checagem de tipos. O TypeScript continua instalado para as ferramentas de geração e o editor.

`bun test` executa os testes dos scripts, dos contratos e de `packages/api-client` (compatibilidade nativa com Vitest no Bun 1.5). `apps/web` permanece no Vitest por depender de `jsdom`, aliases do Vite para `next/link` e `next/navigation`, `@testing-library/jest-dom/vitest` e isolamento de `vi.mock` por arquivo.

Consulte as [notas do Bun 1.5.0](https://bun.com/blog/bun-v1.5.0), a [documentação do formatador](https://bun.com/docs/format) e a [documentação do linter](https://bun.com/docs/lint).
