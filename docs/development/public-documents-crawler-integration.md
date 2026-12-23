# Public Documents Crawler Integration (`vbvppl-crawler` → Evidentia)

Runbook integrating the standalone Python crawler (`D:\repos\vbvppl-crawler`, v1.0.0) into Evidentia's shared Public Documents corpus (`legal_documents`).

## Architecture & Ownership

- **Python (`D:\repos\vbvppl-crawler`)** crawls/reads `vbpl.vn` sources and exports atomic JSON envelopes conforming to `vbvppl-crawler.export.v1` via `export_evidentia.py`. All existing `main.py` subcommands (`crawl`, `fetch-sitemap`, `backfill`) remain unchanged.
- **TypeScript (`d:\repos\evidentia`)** owns contract validation, untrusted HTML sanitization & Vietnamese legal hierarchy parsing, official source URL allowlisting, semantic deduplication, staging tables, revision conflict checks, Admin tRPC authorization, and atomic corpus publication.

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes (for DB ops) | — | PostgreSQL connection string (e.g. `postgresql://postgres:change_this_password_on_production@localhost:5432/lobechat`). CLI enforces localhost unless `--allow-remote` is passed. |
| `PUBLIC_LAW_ALLOWED_SOURCE_HOSTS` | No | `vbpl.vn,www.vbpl.vn` | Comma-separated official source host allowlist accepted by the import adapter. |
| `DEFAULT_FILES_CONFIG` | No | managed by Admin | Optional server-side embedding model config for strict `--publish-embeddings` mode. |

Keep credentials and local overrides inside ignored files (`.env.development.local`, `vbvppl-crawler/.env`).

## JSON Contract (`vbvppl-crawler.export.v1`)

```json
{
  "schemaVersion": "vbvppl-crawler.export.v1",
  "crawler": { "name": "vbvppl-crawler", "version": "1.0.0", "mode": "html_fixture|sqlite_db|postgres_db|live_url" },
  "batchId": "vbvppl-abc123def456",
  "completed": true,
  "exportedAt": "2026-12-23T09:59:46Z",
  "summary": { "requested": 1, "exported": 1, "failed": 0 },
  "errors": [],
  "documents": [
    {
      "sourceGuid": "165913",
      "vbplUrl": "https://vbpl.vn/van-ban/chi-tiet/...",
      "docName": "Luật Giao dịch điện tử",
      "docIdentity": "20/2023/QH15",
      "docTypeName": "Luật",
      "issueDate": "2023-06-22",
      "effectDate": "2024-07-01",
      "expireDate": null,
      "effectStatusName": "Chưa xác định",
      "organNames": ["Quốc hội"],
      "jurisdiction": "central",
      "downloadStatus": "html",
      "docContent": "<p>...</p>",
      "relatedDocs": [],
      "validityHistory": [],
      "provisionVersions": [],
      "warnings": [],
      "scrapedDate": "2026-12-23T08:00:00Z"
    }
  ]
}
```

Evidentia's importer also accepts pre-normalized Evidentia JSON arrays (`public-documents-smoke.json`, `public-documents-revision.json`, `luat-giao-dich-dien-tu-20-2023-qh15.sample.json`, `thong-tu-02-2026-tt-bng.full.json`) through the exact same pipeline.

Incomplete batches (`"completed": false`) are rejected with `INCOMPLETE_CRAWLER_BATCH`. Volatile fields (`scrapedDate`, `exportedAt`, `batchId`) are excluded from semantic hashing so reruns never create false revisions.

## 1. Setup

### Python crawler (`D:\repos\vbvppl-crawler`)

```powershell
Set-Location D:\repos\vbvppl-crawler
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
playwright install chromium  # only needed for --use-browser
```

### Evidentia (`d:\repos\evidentia`)

```powershell
Set-Location d:\repos\evidentia
pnpm install
# Apply database migrations (includes 0246_* staging tables)
pnpm db:migrate
```

## 2. Export 1 Document from `vbvppl-crawler`

```powershell
Set-Location D:\repos\vbvppl-crawler

# A. Offline HTML fixture (safe, deterministic)
.\.venv\Scripts\python.exe export_evidentia.py `
  --from-html-fixture d:\repos\evidentia\apps\server\src\services\admin\publicLawCrawler\__fixtures__\vbpl-luat-20-2023-qh15.html-fixture.json `
  --output d:\repos\evidentia\.local\export-fixture.json

# B. Existing crawler SQLite / PostgreSQL warehouse (1 document)
.\.venv\Scripts\python.exe export_evidentia.py --from-db legal_warehouse.db --limit 1 --output .local\export-one.json
.\.venv\Scripts\python.exe export_evidentia.py --from-db postgres --doc-identity "20/2023/QH15" --output .local\export-one.json

# C. Live vbpl.vn URL (1 document, Next.js Server Action HTTP client; add --use-browser for Playwright fallback)
.\.venv\Scripts\python.exe export_evidentia.py `
  --url "https://vbpl.vn/van-ban/chi-tiet/luat-giao-dich-dien-tu-so-20-2023-qh15--165913" `
  --limit 1 `
  --output .local\export-live.json
```

## 3. Preview, Stage, Apply & Verify in Evidentia

```powershell
Set-Location d:\repos\evidentia

# Offline validation / dry-run (no DB write)
bun run scripts/syncPublicDocuments/index.ts --source .local\export-fixture.json --offline

# Read-only DB preview (compares new / changed / unchanged / invalid)
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --source .local\export-fixture.json

# Stage into legal_document_import_batches / legal_document_import_candidates (does NOT touch legal_documents)
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --source .local\export-fixture.json --stage

# Apply a staged batch (preserves existing IDs, prepares pending chunks)
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --apply --batch-id <batchId>

# Apply revision fixture (updates FIXTURE-01 in place while keeping its ID)
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --source public-document-crawler-handoff\fixtures\public-documents-revision.json --apply

# Check batch history & reader vs published index sync status
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --status

# Strict atomic publish (computes embeddings BEFORE committing DB transaction; rolls back / stays staged on failure)
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --apply --batch-id <batchId> --publish-embeddings
```

## 4. Admin tRPC API (`systemAdminProcedure`)

All write endpoints require an authenticated system administrator session (`adminSession: true`, role `admin`). Ordinary authenticated users can continue reading published documents via `legalDocument.*` and `/public-documents`.

- `admin.previewPublicLawImport`
- `admin.stagePublicLawImport`
- `admin.listPublicLawImportBatches`
- `admin.getPublicLawImportBatch`
- `admin.applyPublicLawImportBatch`
- `admin.discardPublicLawImportBatch`
- `admin.publicLawRevisionSyncStatus`

## 5. Tests

```powershell
# Crawler unit tests
Set-Location D:\repos\vbvppl-crawler
.\.venv\Scripts\python.exe -m unittest discover -s tests -v

# Evidentia focused checks
Set-Location d:\repos\evidentia
$env:TEST_SERVER_DB = '0'
bun run check `
  packages/types/src/legalDocument.ts `
  packages/database/src/schemas/legalDocument.ts `
  apps/server/src/services/admin/publicLawCrawler/ `
  apps/server/src/routers/lambda/admin.ts `
  scripts/syncPublicDocuments/
```

## 6. Design Decisions & Known Limitations

- **Single active row per document ID**: `legal_documents` keeps one active record per stable ID so `/public-documents/:lawId`, favorites, and citations stay valid. On revision updates, the previous `sourceSha256`, `semanticSha256`, and `updatedAt` are stored in `metadata.legalImport.previousRevision`, and the full staged candidate history remains in `legal_document_import_batches` / `legal_document_import_candidates`. Full multi-version historical reading & retrieval remains a separate `COR-01`/`PUB-01` milestone.
- **Publishing failure safety**: With `publishEmbeddings: true`, provider embedding requests run strictly **before** the PostgreSQL commit transaction. If embedding fails, the batch remains `staged` with `errorMessage`, and both the reader (`legal_documents`) and Legal Agent retrieval (`legal_document_chunks`) keep serving the previous revision.
- **Optimistic concurrency**: Staging records `expectedPreviousSha256` per document. If a document changes before apply, the transaction aborts with `REVISION_CONFLICT`.
