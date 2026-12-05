---
name: typescript
description: Write or change Evidentia TypeScript types, imports, exports, async operations and error handling.
---

# Evidentia TypeScript

- Let types infer where clear; use explicit public contracts and shared domain types at boundaries. Prefer `unknown` and validation for untrusted input over `any` or unchecked assertions.
- Search existing utilities before adding parsing, normalization or record guards. Reuse `@lobechat/utils` or installed libraries rather than duplicating helpers.
- Prefer named exports for new modules, with framework/config/lazy-loader exceptions. Moving a file preserves existing exports and callers.
- Let lint own import sorting and separate type imports. Prefer `interface` for object contracts, `type` for unions and `satisfies` when checking a literal without widening it.
- Use asynchronous IO for new async paths. Preserve synchronous framework contracts rather than refactoring an unrelated call chain. Never block a request/render path with synchronous IO.
- Await operations whose result or cleanup the next step depends on. Bound concurrency when work scales with user/runtime input. Do not silently swallow failures; surface them at the owning error boundary and clear pending state in `finally`.
- Keep cleanup, cancellation, validation and authorization intact when moving code. A fallback must not turn a failed request into an apparent success.
- Avoid `@ts-ignore`; use a documented `@ts-expect-error` only for a verified external limitation. Fix the type or boundary rather than coercing through `any`.
- Keep secrets and private content out of logs. Preserve existing logging namespaces and use the appropriate server/client logger.

Follow the file layout and focused-check commands in `AGENTS.md`. Do not introduce generic wrappers, configurable factories or cross-package abstractions without a present caller that needs them.
