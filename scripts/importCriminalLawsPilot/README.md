# Criminal-law pilot import

Import unified document JSON into the shared catalogue, or replay the historical three-law pilot into a confirmed local user's private library.

| Target           | Script                                                               | Result                                              |
| ---------------- | -------------------------------------------------------------------- | --------------------------------------------------- |
| Shared corpus    | `shared.ts --source <document.json> --apply`                         | Stores structured documents for the public reader   |
| Personal library | `index.ts --source <JSON> --audit <audit-results.json> --owner <id>` | Previews the historical pilot for one local account |

The shared import accepts an array of documents with `body.preamble` and nested `body.sections`. It previews by default and rejects changes to existing records on `--apply`. The public reader renders this body. Admin Public Laws ingest walks the same body to create chunks from the content attached to each provision, then computes embeddings. A section with child provisions can also have its own lead-in text.

## Run the personal pilot

Use the phase 1 audit that matches the source SHA-256. The pilot covers `100/2015/QH13`, `12/2017/QH14`, and `86/2025/QH15`.

```bash
bun run scripts/importCriminalLawsPilot/index.ts \
  --source /absolute/path/CentralCriminalLaws.json \
  --audit /absolute/path/audit-results.json \
  --owner <confirmed-local-user-id>
```

This defaults to a dry run and writes `.local/central-criminal-laws-pilot/plan.json`. Add `--apply` to create the private Knowledge Base, three source-derived pages, a quality-report page, internal file mirrors, and source chunks with both file/document links.

The offline operator must confirm which local account owns the import. The `--owner` flag is an administrative target, not request authentication; this script is not exposed through an API. All data and joins use that owner with a null workspace, and visibility is explicitly private. No agents are attached.

The importer preserves raw chunk text, source IDs, hierarchy, unknown source metadata, history, canonical amendment payloads, and scope-bearing references. Quality observations keep their source JSON paths in metadata. Derived pages include a review banner and a separate quality report; no amendment instructions are applied to source text. Metadata provenance remains unverified.

Before DB writes, it archives the original source bytes and audit under ignored `.local/central-criminal-laws-pilot/`; an existing mismatched archive is never overwritten. Back up this directory with the development DB if keeping the pilot. The archive is local, not uploaded or downloadable through the app. Pages use Evidentia's existing `custom/document` / `internal://document/placeholder` mirror contract, so no object-storage service is needed. This supersedes the phase 1 suggestion to generate S3 text files for the pilot.

One transaction creates and validates the complete pilot. An owner-scoped advisory lock and existing client-ID constraints serialize reruns. Rerunning verifies all expected text, metadata, links, ownership, privacy and zero embeddings; it reuses the existing KB and refuses to overwrite a changed or partial pilot. A deleted pilot is not silently recreated. Archives remain if DB work fails; the script does not delete user data or implement a destructive rollback command.

The CLI reports `IMPORT_COMMITTED` or `IMPORT_ALREADY_COMMITTED` before writing the result artifact. If finalization fails, check the error code and the `databaseCommitted` field. Rerunning with the same inputs verifies the persisted import and regenerates a result. Error output includes document identifiers where applicable and omits document bodies.

No parse service, model runtime, embedding task, storage uploader or new endpoint is called. Empty embedding/task references are verified inside the transaction. Generic manual parse/embed actions remain ordinary app controls; do not invoke them for this pilot until a later phase is authorized.

```bash
bun run check scripts/importCriminalLawsPilot/prepare.ts \
  scripts/importCriminalLawsPilot/import.ts \
  scripts/importCriminalLawsPilot/index.ts \
  scripts/importCriminalLawsPilot/prepare.test.ts \
  scripts/importCriminalLawsPilot/README.md
```

Unit tests cover source preservation, ancestor amendments, exact warning paths, checksum and schema validation, and duplicate/missing selections. Local runtime evidence should separately verify transaction rollback, rerun idempotency, owner isolation and absence of embeddings. This is a fixed pilot tool, not a bulk ingestion or legal applicability engine. No database migrations or new dependencies are required.
