# Evidentia

A Vietnamese legal AI CS capstone project. The first demo focuses on legal Q\&A,
document lookup, inspectable citations, and an administrator-managed legal corpus.
See the [product scope](docs/development/evidentia-product-scope.md) for planned
features and completion criteria; not every item is implemented yet.

## Local development

Use the versions in `package.json` and `.github/actions/setup-env/action.yml`.
Install dependencies with `pnpm install`. Reuse existing environment files;
for a new checkout, copy `.env.example.development` to `.env.development.local`
and `docker-compose/dev/.env.example` to `docker-compose/dev/.env`. Replace example
credentials and configure the intended model provider. Do not commit secrets.

```sh
bun run dev:docker
pnpm db:migrate
bun run dev:evidentia
```

Use the local URLs printed by the runner. PostgreSQL, Redis, RustFS and SearXNG
are started by `dev:docker`; start only the services needed for your task.
PostgreSQL files live outside the checkout by default. Never reset an existing
database merely to update the app.

## Checks and builds

```sh
bun run check path/to/changed-file.ts
bun run build:evidentia
```

`check` runs lint and related tests. Add `--type` for a repository type check.
Avoid the full `bun run test` suite for a focused change.

For local Docker packaging, run `bun run self-hosting:docker`. The image is built
from this checkout as `evidentia:local`. Configure `APP_URL` to the deployed origin
before building and running (Docker: `docker build --build-arg APP_URL=https://your-host -t evidentia:local .`). Existing database, Redis and storage configuration
must continue pointing at the same data. A build does not deploy or migrate data.

## References

- [Development guide](AGENTS.md)
- [UI principles](DESIGN.md)
- [Contribution checks](CONTRIBUTING.md)
- [Source provenance and attribution](UPSTREAM.md)
- [Inherited license](LICENSE)

Developed from LobeHub.
