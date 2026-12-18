<p align="center">
  <img src="public/logo.svg" alt="Evidentia logo" width="96" height="96" />
</p>

# Evidentia

An AI workspace for Vietnamese legal research. Ask the Legal Agent a question, find public legal documents, or organize your research in a shared project.

[What's new in beta.3](docs/releases/0.1.0-beta.3.md) · [System specification](docs/development/evidentia-system-specification.md)

## Local development

1. Install Docker and use the Node.js, Bun, and pnpm versions from the repository. [CI setup](.github/actions/setup-env/action.yml) · [Package configuration](package.json)

2. Run `pnpm install` from the repository root.

3. Reuse your local environment files. On a new checkout, copy `.env.example.development` to `.env.development.local` and `docker-compose/dev/.env.example` to `docker-compose/dev/.env`. Set local credentials and a model provider.

4. Start the services, run migrations, then start Evidentia.

   ```sh
   bun run dev:docker
   pnpm db:migrate
   bun run dev:evidentia
   ```

5. Open the URL printed by the dev runner.

Docker provides PostgreSQL, Redis, RustFS, and SearXNG. Preserve the existing database and environment files when upgrading.

Public Law keyword and hybrid search use Python 3 and [BM25S](https://github.com/xhluca/bm25s). For local development, install the dependencies in a virtual environment and set `PUBLIC_LAW_BM25_PYTHON` to its Python executable if they are unavailable to `python3`:

```sh
uv venv .local/public-law-bm25
uv pip install --python .local/public-law-bm25/bin/python -r apps/server/src/services/publicLaw/bm25s/requirements.txt
export PUBLIC_LAW_BM25_PYTHON="$PWD/.local/public-law-bm25/bin/python"
```

The Docker image includes these dependencies.

Run `bun run dev:admin` in a second terminal and open [localhost:3014](http://localhost:3014/). Sign in through the same screen as the main app, using a user with the system admin role. Admin uses the running Evidentia backend on port 3010. Set `ADMIN_BACKEND_ORIGIN` if the backend uses another port. `bun run build:admin` writes the Admin SPA to `apps/admin/dist/web`.

## Checks and builds

| Task                                             | Command                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------- |
| Check changed files                              | `bun run check path/to/changed-file.ts`                                   |
| Build Evidentia Web                              | `bun run build:evidentia`                                                 |
| Preview the public landing page                  | `bun run dev:official`                                                    |
| Build the landing page into `apps/official/dist` | `bun run build:official`                                                  |
| Build the local Docker image                     | `docker build --build-arg APP_URL=https://your-host -t evidentia:local .` |

The landing page lives in `apps/official` and links visitors to the Evidentia Web app.

Set `APP_URL` to the public app origin before packaging. See the [deployment runbook](docker-compose/deploy/README.md) for HTTPS, migrations, and upgrades.

## Project guides

- [Contribute and run checks](CONTRIBUTING.md)
- [Find code and development rules](AGENTS.md)
- [Follow the UI principles](DESIGN.md)
- [Read the project origins and license terms](UPSTREAM.md)

![Evidentia legal research on desktop and mobile](docs/images/evidentia-preview.webp)

Evidentia is a computer science capstone project developed from LobeHub. [Inherited license](LICENSE)
