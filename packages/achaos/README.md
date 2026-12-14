# Agent Chaos infrastructure

The `@achaos/*` packages support controlled failure tests for agent runtimes.

- `@achaos/core` — portable experiment, effect, safety, oracle, receipt and result contracts.
- `@achaos/runner` — validated fixture loading and deterministic lifecycle execution.
- `@achaos/runtime` — Agent Runtime hook and completion-delivery adapters.
- `@achaos/database` — schema-independent mutation and rollback port.
- `@achaos/process` — ownership-checked destructive process injection.
- `@achaos/testing` — deterministic test targets and scenario helpers.

Keep application incident scenarios and fixtures under `.agents/chaos`. Goal, Agent Evals, CI, and self-improvement workflows use the shared packages.
