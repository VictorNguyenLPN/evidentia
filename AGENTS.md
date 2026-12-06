# Evidentia development guide

Shared instructions for Codex and Google Antigravity, maintained for a team of 1–2 developers. This checkout and its tests are the source of truth.

## Agent setup

- Keep shared rules here and reusable task guidance in `.agents/skills/<name>/SKILL.md`. Both tools read `AGENTS.md` and discover that skill directory directly; do not copy the guidance into tool-specific folders.
- Codex reads `AGENTS.md`; explicit skill invocation uses `$skill-name`. Antigravity reads workspace rules and exposes skills as `/<skill-name>`. Open the repository root as the workspace so both tools see the same files.
- Keep skill frontmatter portable: `name` and `description`. Tool-specific metadata belongs in that tool's supported configuration only when needed. No repository model, permission, MCP, or global account settings are required for this setup.
- Use the user's language in discussion; keep code identifiers and shared technical documentation in English.
- Inspect status and callers before editing. Preserve unrelated work. Keep changes small, reuse existing code, and avoid new dependencies or abstractions for hypothetical needs.
- Work directly on ordinary tasks. Do not require multi-agent reviews, formal plans, hosted reports, external design archives, or scheduled audits. Delegate only when requested.
- Keep credentials and local artifacts in ignored files. Do not print secrets. Do not reset databases, delete user data, publish, push or merge without authorization.

## Product and code map

Primary target: Evidentia Web. Use `dev:evidentia` and `build:evidentia` from `package.json`.

| Area                                    | Location                                     |
| --------------------------------------- | -------------------------------------------- |
| HTML/auth/API shells                    | `src/app`                                    |
| SPA router, loaders and route metadata  | `src/spa`                                    |
| Thin route segments                     | `src/routes`                                 |
| Domain UI, shared components            | `src/features`, `src/components`             |
| Client API services, state              | `src/services`, `src/store`                  |
| Backend runtime, services and routers   | `apps/server/src` (imported as `@/server/*`) |
| Schemas, queries and migrations         | `packages/database`                          |
| Shared models, tools and agent runtimes | `packages`                                   |
| Locale source and translated resources  | `packages/locales/src/default`, `locales`    |
| End-to-end tests                        | `e2e`                                        |

Auth/share/workbench micro apps remain in `apps`. The standalone CLI source has been removed. Mobile, canvas, device and other optional code also remains. Presence is not proof that a feature is enabled: inspect the `DISABLE_*` flags in `.env.example`, package scripts and route/build gates before touching those paths. Keep the Evidentia exclusions intact unless the task changes them. There is no Electron app build in this checkout.

`@lobechat/*`, `@lobehub/*`, existing environment-variable names and CSS token namespaces are live dependency/configuration contracts. Keep them unchanged unless the task explicitly migrates them. Do not use upstream hosted servers, accounts, release workflows or private repositories as development prerequisites.

## Local development

Use `pnpm` for dependencies, `bun run` for scripts and `bunx` for executables. Node and package-manager versions come from `.github/actions/setup-env/action.yml` and `package.json`.

```bash
pnpm install
# Configure root and docker-compose/dev environment files from their examples.
bun run dev:docker
pnpm db:migrate
bun run dev:evidentia
```

Reuse existing environment files. Docker starts PostgreSQL, Redis, RustFS and SearXNG; start only what the task needs. Use the local URL and ports printed by the dev runner. Frontend-only work can use `bun run dev:spa:evidentia` with the intended local backend already configured. The dev runner builds the file-parse worker; standalone server commands may need `build:file-parse-worker` and an absolute `FILE_PARSE_WORKER_PATH`.

## Task guidance

Read the relevant skill, not the entire catalog:

- `react`: TSX, styles, routes, dialogs and user-facing interaction.
- `typescript`: TS/TSX/MTS types, imports and async code.
- `data-fetching-architecture`: client API calls, replica data, cache refresh and async UI states.
- `zustand`: store shape, actions, selectors and optimistic state.
- `backend`: tRPC, server services, Redis, database isolation and migrations.
- `testing`: focused Vitest/E2E checks and regression coverage.
- `acceptance`: inspect changed behavior on the actual local app.
- `review`: review a diff or PR when requested.

## File layout

Use PascalCase for components, `useXxx` for hooks, camelCase for other modules and kebab-case for packages. Prefer named exports; preserve framework-required defaults and existing exports when moving a module. Shared siblings are `constants.ts`, `types.ts`, `style.ts` and `utils.ts`; keep single-use values with their owner. Use `testUtils.ts` for shared test helpers, not a generic `helpers/` folder.

Tests for one module belong beside it; integration tests and shared infrastructure can use `__tests__`. Keep source and test files at or below 1200 lines; an oversized file must not grow. Split at a meaningful boundary and preserve its public import path, exports, validation and error handling. Do not refactor neighboring code merely to match these conventions. The file-size gate exempts declarations, generated code, default locale tables and the six reviewed model metadata tables listed in `.agents/scripts/check/fileSize.ts`; other modules under `aiModels/` remain subject to the limit.

## Checks and delivery

Run `bun run check [explicit-changed-paths...]`. The default runs lint and related tests; `--lint`, `--test` and `--type` compose. `--type` checks the full repo. Lint can autofix files, so inspect its diff. Never use `bun run test` for a focused change: it runs the full suite.

Bug fixes need a regression test; pure CSS changes need no source-string test. Run package tests from their owning package/config. Check changed behavior, not implementation wording. Use local browser evidence only when it helps verify a visible outcome; instruction-only changes need no product acceptance. Report what changed, checks run and anything unverified.

Use `main` as the integration/PR base and rebase for pulls. Keep an in-progress branch unless the task calls for a new one. New Codex branches use `codex/<type>-<feature>`; Antigravity branches use `<type>/<feature>`, unless the user specifies a name. Commits use a gitmoji prefix. Stage only task-owned changes and create draft PRs by default when authorized. Do not assume upstream translation or release automation exists.

Add English UI keys in `packages/locales/src/default`, mirror them to `locales/en-US` and keep affected `locales/zh-CN` keys aligned with the existing locale policy. Other missing keys fall back to English; disclose deferred translations. Bulk `bun run i18n` is an optional credentialed operation. Do not add hardcoded translated UI strings.

Use [DESIGN.md](DESIGN.md) for Evidentia's UI principles. Improve these instructions only when a recurring, demonstrated issue justifies it; avoid growing a second process manual.
