---
name: acceptance
description: Verify changed Evidentia behavior in the real local app and report inspected evidence and untested paths.
---

# Evidentia local acceptance

Run acceptance for changed product behavior. Reuse valid evidence after a rebase or PR change. Documentation, instructions, tooling, and refactors can use focused checks when behavior stays the same.

Start the [local Evidentia preset](../../../README.md#local-development) or use an explicitly selected deployment containing the change. Sign in through the app with a test account and confirm the route and its required services are available.

## Verify only affected outcomes

1. State the expected result and triggering action. Use a small checklist proportional to the task.
2. Run the scenario with the available browser, API or CLI tools. UI changes need rendered inspection: inspect copy, tool cards, parent replies and recoverable error states where relevant. An API response or unit test is not a UI result.
3. Capture before/after evidence for changed existing UI when useful and available. Record a missing baseline instead of inventing one. Inspect saved images/recordings before using them as proof.
4. Record pass/fail/blocked, what was observed, and relevant evidence paths. Missing tools, auth or services are blocked checks, never passes.
5. Stop only processes/browser sessions started by this run and report remaining limitations.

Keep reports and captures under ignored `.local/acceptance/<task>/`. Record checkout revision/dirty state, preset, target URL, expected/observed results and the evidence that supports them. Avoid secrets and unrelated user data.

Report local evidence alongside tests, lint, and type checks. Obtain authorization before sending or publishing evidence externally.
