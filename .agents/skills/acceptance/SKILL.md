---
name: acceptance
description: Verify changed Evidentia behavior on the real local app or a selected deployment, inspect evidence, and report outcomes locally.
---

# Evidentia Acceptance

This entry is maintained for Evidentia. The inherited LobeHub publication workflow is not a requirement for this fork. Read [the project adapter](../../acceptance/PROJECT.md) and [the process](../../acceptance/PROCESS.md) before running product verification.

## Decide whether to run

- Skip a fresh product run for documentation/instruction-only changes, tooling-only changes or pure refactors without behavior changes. Keep applicable quality checks and explain the exemption.
- Reuse existing observations and evidence when they cover the delivered behavior and relevant changes have not invalidated them. A new PR, rebase or report request alone does not require another run.
- For uncovered behavior changes, verify only affected outcomes on code from this checkout. Use the configured Evidentia deployment only when it actually contains the change.

## Verify observable outcomes

- UI behavior needs browser inspection. For changed text, layout, errors, agent tool cards or parent replies, capture the affected rendered state; a unit test or direct API probe is insufficient. Use before/after evidence for an existing visible behavior when feasible; disclose a missing baseline.
- API/CLI-only behavior may use direct requests and terminal output. Verify user/workspace isolation when the change touches scoped data, using designated test fixtures.
- Set up the local preset and authenticate through the real app. Do not weaken authentication or point the run at LobeHub production to bypass a local setup issue.
- Use available browser tools or a supported local runner. Missing tools, credentials, services or inaccessible flows are blocked checks, never passes. Do not require macOS, Electron or native mobile tools for Evidentia Web.
- Keep the plan proportional to the change. Use the current agent for ordinary verification; delegate only when explicitly authorized by the task or applicable instructions.

## Evidence and report

Store local artifacts under ignored `.local/acceptance/<task>/`. For each outcome record the action, expected result, observation, pass/fail/blocked status and an evidence path. Identify the checkout revision, dirty state, preset and URL; keep secrets and unrelated user data out of captures. Inspect images and recordings before claiming they prove a result.

Report what passed, failed or remained untested, with links to the report/evidence. Stop only processes and browser sessions created by this run. Tests, lint and type checks remain separate gates.

No LobeHub account, `lh acceptance` ingest, upstream URL, paid model, approval ritual or independent reviewer is required merely to verify a local change. External publication requires the user's request and a verified destination.

Inherited helper scripts and reference documents remain for specialized use; inspect a helper's target, environment and prerequisites before invoking it. They do not override this entry or the local project adapter.
