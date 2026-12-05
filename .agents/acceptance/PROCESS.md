# Evidentia verification process

1. Identify the changed user outcome and any reusable evidence. Skip a fresh product run when `acceptance` says the delivery is exempt.
2. Confirm checkout, preset, target URL, required services and test identity using [PROJECT.md](PROJECT.md). Do not overwrite the user's environment or switch the target to upstream production.
3. Write a small set of observable checks and run them with the available browser, API or CLI tools. UI outcomes require rendered inspection. Capture failures and blocked paths as well as successful states.
4. Save inspected evidence and a report under `.local/acceptance/<task>/`. Record revision/dirty state, target, actions, expected/observed results, verdicts and evidence paths. Redact credentials.
5. Stop only resources this run created. Report coverage, evidence links and limitations separately from automated quality checks.

No separate plan-approval gate or hosted publication step is required for ordinary authorized local verification. Ask for missing information only when it blocks the work. External messages and publication need explicit authorization.
