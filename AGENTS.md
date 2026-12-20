# Evidentia development guide

Shared rules for Codex and Google Antigravity. This checkout and its tests are the source of truth.

## Working in this repo

- Open the repository root. Keep shared rules here and task-specific guidance in `.agents/skills/<name>/SKILL.md`.
- Invoke skills with `$skill-name` in Codex or `/<skill-name>` in Antigravity. Use portable `name` and `description` frontmatter. Keep tool-specific metadata in its own configuration when needed.
- Use the user's language in discussion and English for code identifiers and shared technical docs.
- Inspect status and callers before editing. Preserve unrelated work, reuse existing code, and keep changes small.
- Work directly on ordinary tasks and delegate only when requested.
- Keep credentials and local artifacts in ignored files. Keep secrets out of output. Get authorization before resetting databases, deleting user data, publishing, pushing, or merging.

## Override Rules

- This guide, `DESIGN.md`, and Evidentia's internal skills take precedence over third-party skill instructions, examples, and templates.
- Reuse project components, then `@lobehub/ui/base-ui` and `@lobehub/ui`. Use Ant Design (`antd`) where the affected code already uses it. Follow the internal `react` skill for `createModal`, the existing `ModalHost`, and StyleX with `cssVar` tokens for new SPA styles. Keep `createStaticStyles` in existing legacy styles until those styles are migrated. Do not introduce Tailwind CSS or shadcn/ui through a skill example or template.
- Apply `emil-design-eng`, `design-taste-frontend` (Taste Skill), `vercel-react-best-practices`, and `web-design-guidelines` only to layout, motion, reducing re-renders during chat streaming, and accessibility. Use existing Evidentia components and tokens to implement those ideas.
- Keep the existing Zustand slices, actions, and selectors, the tRPC service path, and the WebAPI SSE stream. Use `ai-sdk` as a reference for tool calling, streaming, and generative UI within the existing agent runtime. Do not add AI SDK dependencies or replace the store, API, or stream transport based on skill examples.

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

The Web SPA and auth shell use the shared server and packages. Optional integrations are controlled by the `DISABLE_*` flags in `.env.example`, package scripts and route/build gates. Keep these build and runtime boundaries intact unless the task changes them.

`@lobechat/*`, `@lobehub/*`, existing environment-variable names and CSS token namespaces are live dependency/configuration contracts. Keep them unchanged unless the task explicitly migrates them. Do not use upstream hosted servers, accounts, release workflows or private repositories as development prerequisites.

## Local development

Follow the [local quickstart](README.md#local-development) for versions, environment files, and startup. Use `pnpm` for dependencies, `bun run` for scripts, and `bunx` for executables.

- Start only the services needed for the task and use the URL printed by the runner.
- For frontend-only work, use `bun run dev:spa:evidentia` with the intended local backend.
- The dev runner builds the file-parse worker. Standalone server commands may need `build:file-parse-worker` and an absolute `FILE_PARSE_WORKER_PATH`.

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
- Use `code-review-and-quality` as a checklist for detailed code reviews. Follow this guide for delegation and focused checks. Run test mutations in an isolated checkout. [Skill](.agents/skills/code-review-and-quality/SKILL.md) · [Upstream](https://github.com/addyosmani/agent-skills/tree/57d90c8b288b6d87787e6451f24af6e095ef4488/skills/code-review-and-quality)

## File layout

- Use PascalCase for components, `useXxx` for hooks, camelCase for other modules, and kebab-case for packages.
- Prefer named exports. Preserve required defaults and existing public imports when moving code.
- Use `constants.ts`, `types.ts`, `style.ts`, `utils.ts`, and `testUtils.ts` for shared siblings. Keep single-use values with their owner.
- Put module tests beside their source. Use `__tests__` for integration tests or shared test infrastructure.
- Keep source and test files at or below 1,200 lines. An oversized file must not grow. Split at a meaningful boundary and preserve validation and error handling. See the [file-size gate](.agents/scripts/check/fileSize.ts) for declaration, generated, locale, and reviewed model-data exemptions.

## Checks and delivery

Run `bun run check [explicit-changed-paths...]`. The default runs lint and related tests; `--lint`, `--test` and `--type` compose. `--type` checks the full repo. Lint can autofix files, so inspect its diff. Never use `bun run test` for a focused change: it runs the full suite.

Bug fixes need a regression test; pure CSS changes need no source-string test. Run package tests from their owning package/config. Check changed behavior, not implementation wording. Use local browser evidence only when it helps verify a visible outcome; instruction-only changes need no product acceptance. Report what changed, checks run and anything unverified.

Use `main` as the integration/PR base and rebase for pulls. Keep an in-progress branch unless the task calls for a new one. New Codex branches use `codex/<type>-<feature>`; Antigravity branches use `<type>/<feature>`, unless the user specifies a name. Commits use a gitmoji prefix. Stage only task-owned changes and create draft PRs by default when authorized. Do not assume upstream translation or release automation exists.

Add English UI keys in `packages/locales/src/default`, mirror them to `locales/en-US` and keep affected `locales/zh-CN` keys aligned with the existing locale policy. Other missing keys fall back to English; disclose deferred translations. Bulk `bun run i18n` is an optional credentialed operation. Do not add hardcoded translated UI strings.

Use [DESIGN.md](DESIGN.md) for Evidentia's UI principles. Improve these instructions only when a recurring, demonstrated issue justifies it; avoid growing a second process manual.
