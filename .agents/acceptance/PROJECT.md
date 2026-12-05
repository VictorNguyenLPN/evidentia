# Evidentia acceptance environment

The primary verification surface is this checkout's Evidentia Web app. Use `AGENTS.md` for installation and `.agents/skills/acceptance/SKILL.md` for evidence requirements.

## Local target

1. Reuse configured ignored environment files; if absent, copy the appropriate `.env.example` templates and fill the required values. Root and `docker-compose/dev` have separate configuration. Do not overwrite an existing file or print secrets.
2. Start only required services. `bun run dev:docker` starts PostgreSQL, Redis, RustFS and SearXNG. Run needed migrations against the designated development database. Do not use `dev:docker:reset` without explicit authorization to delete its data.
3. Use `bun run dev:evidentia`; read its printed Next.js and Vite ports. Use the local Next.js URL for full-stack verification. `bun run build:evidentia` plus `bun run start` is an alternative when production build behavior is the outcome; inspect the start port in `package.json`.
4. Authenticate through the app with a test account. A server mock user is not a browser login. For queue/workflow paths, inspect the configured runtime and provision required QStash/Redis services only when that path needs them; do not assume the inherited acceptance scripts match this environment.
5. Confirm that the request reaches the code path under test. An excluded route, a different runtime, an upstream backend or a login redirect is not a successful verification.

The Evidentia preset disables canvas, mobile auth/TRPC, excluded webhooks/workflows/device routes, share SPA and workbench SPA. A task targeting one of these must explicitly identify its intended preset and outcome; do not silently enable it for all development.

## Other retained surfaces

`apps/cli` is a separate install. Point its server and gateway configuration explicitly at the test target before executing authenticated commands; its inherited LobeHub defaults are not Evidentia targets. Mobile web, bot adapters and micro-app sources remain, but verify them only when the task targets them. The removed `apps/desktop` is not a local verification option.

Use local reports under `.local/acceptance/`. No upstream hosted report is mandatory. The inherited scripts/references in this directory are optional historical helpers: inspect them before reuse, especially those that seed users, mint tokens, change databases, start broad infrastructure, or depend on macOS/removed Desktop code. They are not default bootstrap instructions.

`config.json` intentionally declares no hosted project. If publication is requested later, resolve the intended Evidentia project explicitly; do not reuse upstream `LOBE`.
