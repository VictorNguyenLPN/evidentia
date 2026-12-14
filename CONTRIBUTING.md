# Contributing to Evidentia

Use the [local quickstart](README.md#local-development) to set up your checkout and the [development guide](AGENTS.md) for repository conventions.

## Branch and pull request

1. Start from `main` and use the branch convention for your tool. [Branch conventions](AGENTS.md#checks-and-delivery)
2. Keep commits focused and open a draft PR against `main`.
3. Describe the change and its verification. Request review from a teammate when touching shared modules. [PR template](.github/PULL_REQUEST_TEMPLATE.md)

## Check your changes

```sh
bun run check path/to/changed-file.ts
```

- Add `--type` for the full type check or use `--test` for related tests only.
- Review any changes made by the lint step.
- Run `bun run build:evidentia` when you need to verify a production Web build.

The pre-commit hook checks staged files. The GitHub **CI** workflow runs lint, type checks, and related tests for eligible changes. Use **Actions → CI → Run workflow** to request the Web build. [Pre-commit hook](.githooks/pre-commit) · [CI workflow](.github/workflows/ci.yml)
