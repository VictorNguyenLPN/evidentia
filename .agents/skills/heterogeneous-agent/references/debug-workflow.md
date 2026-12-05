# Evidentia external-agent debug workflow

The retained path is CLI/device launcher → external-agent adapter → server persistence / client executor → Web UI. `apps/desktop` and its live-trace recorder are removed.

1. Locate the actual launcher in `apps/cli/src/device/agentRun.ts`, `apps/cli/src/tools/heteroTask.ts` or `packages/heterogeneous-agents/src/spawn`. Read its spawn arguments, environment, session/resume handling and provider binding before reproducing.
2. Use existing raw output when available. Do not assume `.heerogeneous-tracing/.last-live-trace` exists or start an external CLI against a real account just to inspect a fixture. Keep credentials out of traces.
3. Compare raw events with `packages/heterogeneous-agents/src/adapters` output. Tool IDs and step boundaries must remain stable; repeated partial/full provider events must not double-count content or usage.
4. Inspect the server heterogeneous-agent services and `src/store/chat/slices/agentRun/actions/transports/hetero/heterogeneousAgentExecutor` for persistence and hydration. Pre-register assistant tools, preserve `parentId` and `tool_call_id`, and keep subagent events in their own scope.
5. Add a focused regression test beside the responsible module. Existing adapter and launcher fixtures are preferable to a new live provider harness. Run `bun run check` with explicit changed paths; for package tests use the owning package/config.
6. If the fix changes user-visible chat, follow `acceptance` and inspect the rendered tool state and parent reply. Unit tests establish mapping logic, not the final Web outcome.

When classifying structured provider fields, compare the same field across allowed, limited and failed events from real or existing fixture data. The presence of a field such as `rate_limit_info` is not itself an error.
