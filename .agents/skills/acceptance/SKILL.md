---
name: acceptance
description: Verify changed Evidentia behavior in the real local app and report inspected evidence and untested paths.
---

# Evidentia local acceptance

First decide whether a product run is needed. Documentation/instruction-only changes, tooling-only changes and pure refactors without behavior changes do not require one. Reuse valid evidence; a new PR or rebase alone does not invalidate it.

For changed behavior, use this checkout's Evidentia preset or an explicitly selected deployment containing the change. Follow `AGENTS.md` for startup and use the printed local URL. Authenticate through the actual app with a designated test account. Check required services for the path being tested; a login redirect, disabled route or different backend is not a successful reproduction.

## Verify only affected outcomes

1. State the expected result and triggering action. Use a small checklist proportional to the task.
2. Run the scenario with the available browser, API or CLI tools. UI changes need rendered inspection: inspect copy, tool cards, parent replies and recoverable error states where relevant. An API response or unit test is not a UI result.
3. Capture before/after evidence for changed existing UI when useful and available. Record a missing baseline instead of inventing one. Inspect saved images/recordings before using them as proof.
4. Record pass/fail/blocked, what was observed, and relevant evidence paths. Missing tools, auth or services are blocked checks, never passes.
5. Stop only processes/browser sessions started by this run and report remaining limitations.

Keep reports and captures under ignored `.local/acceptance/<task>/`. Record checkout revision/dirty state, preset, target URL, expected/observed results and the evidence that supports them. Avoid secrets and unrelated user data.

Local reporting is sufficient; no account, paid model, independent reviewer, hosted upload or formal plan-approval stage is required merely to verify an authorized local task. External messages or publication need explicit authorization. Tests/lint/type checks remain separate quality gates.
