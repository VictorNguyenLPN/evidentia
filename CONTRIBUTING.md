# Contributing to Evidentia

Source history and inherited terms are recorded in [UPSTREAM.md](UPSTREAM.md).

## Branching & PR Flow

1. Create a branch from `main` using `codex/<type>-<name>` for Codex work.
2. Keep commits clear and focused; open a PR targeting `main`.
3. Fill in the short PR template (summary, changes, verification) and request review from a teammate when touching shared modules.

## Local Checks Before Opening a PR

- Static checks (same as CI):
  - `bun run lint:ts`
  - `bunx stylelint "{src,tests}/**/*.{css,less}" --allow-empty-input`
  - `bun run type-check`
  - `bun run lint:circular`
- Targeted unit tests (avoid `bun run test`, which runs the entire monorepo suite):
  - `bun run check --test <changed-file-path>`
- Production web build (optional before major merges):
  - `bun run build:evidentia`

## Git Hooks & CI

- `.githooks/pre-commit` runs `lint-staged` and the file-size gate on staged files (and `npm run type-check` if committing directly to `main`).
- GitHub Actions (`.github/workflows/ci.yml`) runs `Lint & Type Check` and related tests automatically on PRs and pushes to `main`. A full `Web Build` job is available on demand via **Actions -> CI -> Run workflow**.
