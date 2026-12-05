---
name: testing
description: Run focused Evidentia Vitest or E2E checks, add regression coverage and diagnose failing tests.
---

# Evidentia testing

Use `bun run check [explicit-changed-paths...]` from the root. It selects owning configs and related tests. Inspect lint autofixes. Never run the full `bun run test` suite for a focused task.

For a manual package test, run from that package with its Vitest config, for example `bunx vitest run --silent='passed-only' '<test-file>'`. Check `package.json` and the nearest config rather than assuming every package shares the root environment.

## Test the behavior

- Reproduce a bug with a failing regression before the fix when practical, then verify it passes. Cover the relevant error or boundary case, not a copy of the implementation.
- A one-module test sits beside it; integration/real-infrastructure tests can use `__tests__`. Split oversized scenarios according to `AGENTS.md`.
- Prefer targeted spies and restore them after a test. Avoid closed mocks that erase unrelated module exports. Do not mock an entire UI library just to bypass missing test setup; inspect the configured shared stubs.
- Reuse the current test database factory and fixtures for database integration tests. Always test user/workspace isolation when query scope changes. External-service calls require designated test credentials and an intended target.
- Add tests for extracted logic/hooks rather than new component snapshots. Maintain existing component tests when their behavior changes. Pure CSS fixes do not need assertions on stylesheet strings.
- Missing prerequisites, skipped cases or zero discovered tests do not establish a pass. Report failures and distinguish pre-existing issues from new regressions.

For store actions, see [the store test notes](references/zustand-store-action-test.md).

## End-to-end checks

`e2e` uses Cucumber and Playwright. Read its package scripts, config and existing scenario tags before running a focused smoke/journey case. Point it at the intended Evidentia test environment. It is not an upstream hosted account or a reason to reset local data.

Use `acceptance` for visual/runtime outcomes that automated checks do not demonstrate. Instructions and configuration-only edits need metadata/link/format checks, not a product run.
