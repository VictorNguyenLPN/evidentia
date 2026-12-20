# Evidentia end-to-end tests

Cucumber runs the scenarios in `src/features/`. Playwright drives the browser, and `src/steps/` and `src/support/` provide the shared steps and test setup.

## Run a focused check

1. Install the repo dependencies and run `bunx playwright install chromium` from `e2e/`.
2. Start an isolated test app or point the suite at an intended local test app. [Local E2E setup](docs/local-setup.md)
3. From `e2e/`, choose a check and set `BASE_URL` to the running app.

   ```sh
   BASE_URL=http://localhost:3006 bun run test:smoke
   BASE_URL=http://localhost:3006 bun run test:routes
   BASE_URL=http://localhost:3006 bun run test:legal
   BASE_URL=http://localhost:3006 bun run test:headed --tags '@smoke'
   ```

The setup script starts the test app on port `3006` by default. Without `BASE_URL`, the browser uses `PORT` or `3010`. Use `bun run test:unit` for the E2E runner's own unit tests.

The legal suite seeds two synthetic editions, a saved answer and a revoked share. Point the suite's `DATABASE_URL` at the same disposable database as the app. Start the app with its normal storage configuration so it can load the transcript. The scenarios use a saved response and require no model provider credentials.

## Write and debug scenarios

- Place Gherkin scenarios under `src/features/` and reuse steps before adding new ones.
- Use an isolated account and a deterministic mock where the scenario needs model output. [LLM mock](docs/llm-mock.md)
- Check the configured reports and use headed mode to debug. [Cucumber config](cucumber.config.js) · [Testing tips](docs/testing-tips.md)
