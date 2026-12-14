<p align="center">
  <img src="public/logo.svg" alt="Evidentia logo" width="96" height="96" />
</p>

<h1 align="center">Evidentia</h1>

<p align="center"><strong>An AI workspace for Vietnamese legal research</strong></p>

<p align="center">
  Ask legal questions, browse Vietnamese legal documents, and organize your research into projects.
</p>

<p align="center">
  <a href="#local-development">Run locally</a> ·
  <a href="CONTRIBUTING.md">Contribute</a> ·
  <a href="UPSTREAM.md">Project origins</a>
</p>

<p align="center"><sub>A computer science capstone project developed from LobeHub.</sub></p>

![Evidentia legal research on desktop and mobile](docs/images/evidentia-preview.webp)

## Evidentia 0.1.0-beta.2

Start a legal question in Chat or switch to Work to continue in a project. Public documents lets you find a law by title or number and download it as Markdown. In Spaces, you can share files for reading and invite others to edit a page. Administrators can now manage model providers and monitor legal document indexing.

See the [beta.2 release notes](docs/releases/0.1.0-beta.2.md) for changes since beta.1, local startup measurements, and database upgrade instructions.

## Evidentia Official

The landing page for `evidentia.io.vn` lives in `apps/official` and links to Chat, Public documents, and Spaces on `app.evidentia.io.vn`. It shares the language and appearance menus with sign-in.

- Run `bun run dev:official` to preview it locally.
- Run `bun run build:official` to generate the static files in `apps/official/dist`. Serve that directory at the public domain.

## Local development

1. Use the versions in `package.json` and `.github/actions/setup-env/action.yml`.

2. Install dependencies:

   ```sh
   pnpm install
   ```

3. Reuse existing environment files. For a new checkout, copy:
   - `.env.example.development` → `.env.development.local`
   - `docker-compose/dev/.env.example` → `docker-compose/dev/.env`

4. Replace example credentials and configure the intended model provider. Do not commit secrets.

5. Start services, migrate the database, and run the app:

   ```sh
   bun run dev:docker
   pnpm db:migrate
   bun run dev:evidentia
   ```

6. Open the local URLs printed by the runner.

- `dev:docker` starts PostgreSQL, Redis, RustFS, and SearXNG. Start only what your task needs.
- PostgreSQL files live outside the checkout by default. Never reset an existing database merely to update the app.

## Checks and builds

- Run lint and related tests for changed files:

  ```sh
  bun run check path/to/changed-file.ts
  ```

- Add `--type` for a repository type check.

- Avoid the full `bun run test` suite for a focused change.

- Build the app:

  ```sh
  bun run build:evidentia
  ```

### Local Docker packaging

1. Set `APP_URL` to the deployed origin before building and running.

2. Build from this checkout with `bun run self-hosting:docker`, or pass the origin explicitly:

   ```sh
   docker build --build-arg APP_URL=https://your-host -t evidentia:local .
   ```

3. Keep database, Redis, and storage configuration pointing at the same data.

- The local image is named `evidentia:local`.
- A build does not deploy or migrate data.
- See the [Docker Compose deployment guide](docker-compose/deploy/README.md) for HTTPS ingress and upgrades.

## References

- [Evidentia Web system specification](docs/development/evidentia-system-specification.md)
- [Development guide](AGENTS.md)
- [UI principles](DESIGN.md)
- [Contribution checks](CONTRIBUTING.md)
- [Source provenance and attribution](UPSTREAM.md)
- [Inherited license](LICENSE)

Developed from LobeHub.
