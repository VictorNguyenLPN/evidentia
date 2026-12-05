---
name: pr
description: Create or update an Evidentia pull request, including an explicitly requested stack of dependent changes.
---

# Evidentia Pull Requests

1. Inspect status, current branch, remotes and the diff against `main`. Resolve the actual repository from the remote; this fork is not `lobehub/lobehub`. Preserve unrelated uncommitted work and do not automatically stage all files.
2. Use `main` as the base unless the user requests a different base or a dependent PR. Use a `codex/<type>-<feature>` branch when a new Codex branch is needed. A large cross-layer diff does not alone require stacked PRs: split only when requested or independently delivered layers require it.
3. Run the focused quality checks from `AGENTS.md`. Read `acceptance` to decide whether behavior needs verification; reuse valid evidence. Instruction-only changes do not need product acceptance. Local reports are sufficient; do not require or publish an upstream LobeHub report.
4. Explain the concrete problem, resulting behavior, validation and material limitations. Use the repository PR template when present. Keep the final scope in the title and body.
5. When creation is authorized, commit only task-owned changes, push to the intended remote branch explicitly, and create a **draft** PR with `gh pr create --draft --base main --body-file <file>` (or the equivalent connected GitHub tool). Use real newlines in the body file. Preserve an existing PR's state unless the user requests a state change.
6. Return the actual PR URL and check results. Do not merge or mark ready without authorization.

For a user-requested stack, each PR must build against its stated base. Describe dependencies and retarget dependent PRs to `main` after their bases merge. Do not reset a dirty checkout or force-push unrelated branches to construct a stack.
