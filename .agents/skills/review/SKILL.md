---
name: review
description: Review an Evidentia diff or pull request for concrete correctness, security, regressions and unnecessary complexity.
---

# Evidentia review

Read the requested diff and enough callers, contracts and tests to understand its actual behavior. Confirm the base branch and preserve the working tree. A review request produces findings; apply fixes only when requested or already authorized.

Use a single focused reviewer by default. Do not create a multi-agent review process, impose a model budget or block ordinary delivery on an independent-review ritual. Follow the user's explicit review scope.

Check the dimensions relevant to the change:

- Correctness: boundary cases, state transitions, races, cancellation and rejected operations.
- Security/data: validation, authorization, user/workspace isolation, secrets, destructive writes and transactions.
- Compatibility: real callers, persisted data, schemas, public types and enabled build targets.
- UI: loading/error/empty states, optimistic rollback, accessibility and rendered text when affected.
- Cost/maintenance: unnecessary code, abstractions/dependencies without a present need, unbounded work and per-row queries.
- Evidence: meaningful regression coverage and actual runtime verification for visible behavior. Do not infer success from an unrun test or source inspection.

Report actionable findings by severity with file/line references, the triggering condition, impact and the smallest correction. Verify each claim against the surrounding implementation; distinguish confirmed defects from uncertainty. Do not report style preferences already handled by lint as bugs.

If no issues are found, say so and name the checks or behavior that remains unverified. Keep the report brief enough for a small team to act on.
