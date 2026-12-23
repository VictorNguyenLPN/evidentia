# Sync Public Documents CLI

Operator entry point for previewing, staging, applying, and discarding `vbvppl-crawler.export.v1` JSON envelopes or Evidentia JSON arrays against the shared Public Documents corpus.

```sh
# Dry-run offline (no DB required)
bun run scripts/syncPublicDocuments/index.ts --source <export.json> --offline

# Dry-run against local DB (read-only preview)
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --source <export.json>

# Stage without modifying legal_documents
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --source <export.json> --stage

# Apply a staged batch (prepares pending chunks by default)
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --apply --batch-id <batchId>

# Apply directly from source (stage + apply)
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --source <export.json> --apply

# Inspect recent batches and reader/index sync status
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --status

# Discard a staged batch
bun --env-file=.env.development.local run scripts/syncPublicDocuments/index.ts --discard --batch-id <batchId> --reason "Superseded"
```

See the full runbook at [docs/development/public-documents-crawler-integration.md](../../docs/development/public-documents-crawler-integration.md).
