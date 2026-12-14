# Store testing

Use this checklist when changing Zustand actions or selectors. Check current coverage with the runner for the files you change.

## What to cover

- Start from a known store state. Verify the state or derived result visible to the caller.
- Cover a representative success case and the failure, rollback, or retry that matters to the action.
- Stub the service boundary for local unit tests. Use the nearest store test for existing helpers and assertions.
- Keep the test beside its action or selector. Use shared test utilities when neighboring tests already have one.

## Run a focused check

```sh
bun run check --test path/to/action.ts
```

Pass a test file directly when you want to verify a single file. Use the owning Vitest configuration for a manual run. [Store-action example](../../.agents/skills/testing/references/zustand-store-action-test.md) · [Zustand guide](../../.agents/skills/zustand/SKILL.md)
