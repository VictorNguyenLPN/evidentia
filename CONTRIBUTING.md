# Contributing to Evidentia

> **Note:** Upstream LobeHub contributing guidelines are archived on branch `legacy`.

## Branching & PR Flow

1. Create a branch from `main` using `feat/<name>`, `fix/<name>`, or `chore/<name>`.
2. Keep commits clear and focused; open a PR targeting `main`.
3. Fill in the short PR template (summary, changes, verification) and request review from a teammate when touching shared modules.

## Local Checks Before Opening a PR

- Static checks (same as CI):
  - `bun run lint:ts`
  - `bunx stylelint "{src,tests}/**/*.{css,less}" --allow-empty-input`
  - `bun run type-check`
  - `bun run lint:circular`
- Targeted unit tests (avoid `bun run test`, which runs the entire monorepo suite):
  - `bunx vitest run --silent='passed-only' <test-file-path>`
- Production web build (optional before major merges):
  - `bun run build:evidentia`

## Git Hooks & CI

- `.githooks/pre-commit` runs `lint-staged` and the file-size gate on staged files (and `npm run type-check` if committing directly to `main`).
- GitHub Actions (`.github/workflows/ci.yml`) runs `Lint & Type Check` automatically on PRs and pushes to `main`. A full `Web Build` job is available on demand via **Actions -> CI -> Run workflow**.
