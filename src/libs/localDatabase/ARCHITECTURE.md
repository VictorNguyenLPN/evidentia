# Local Database Architecture

The local database stores replica copies of server data in `query-projections`. The same adapter contract serves IndexedDB on the Web and SQLite over IPC on desktop. [Replica storage](../replica/storage.ts)

SWR keeps request state in memory. A one-time cleanup removes the old `swr-cache` collection and `lobechat-swr-cache:*` entries. [Legacy cleanup](../../spa/initialize/purgeLegacySWRCache.ts)

```text
Repository / feature
        │
        ▼
LocalDatabaseAdapter
   ┌────┴──────────────┐
   ▼                   ▼
IndexedDB          Electron IPC
                        │
                        ▼
               Drizzle query builder
                        │
                        ▼
                   node:sqlite
```

## Ownership

| Layer                            | Responsibility                                                        |
| -------------------------------- | --------------------------------------------------------------------- |
| `src/libs/localDatabase`         | Runtime-neutral contract, adapter registration, IndexedDB adapter     |
| `src/libs/replica/storage.ts`    | Replica row storage (`query-projections`) and its key semantics       |
| `apps/desktop/src/main/database` | SQLite client, Drizzle schema, and migration execution                |
| `LocalDatabaseSrv`               | Collection-scoped reads and writes expressed through Drizzle builders |
| Electron IPC                     | Serialization and process-boundary transport only                     |

## Migration invariants

- Migration manifests are append-only and ordered by increasing integer version.
- A released migration is immutable. Schema corrections use a new migration.
- Every SQLite migration runs in its own `BEGIN IMMEDIATE` transaction.
- Applied SQLite migrations record their version, stable name, checksum, and timestamp.
- Startup rejects unknown newer versions and checksum drift instead of silently mutating history.
- IndexedDB upgrades run inside the browser-provided version-change transaction.
- Data backfills do not belong in schema migrations. Add a resumable, idempotent process when a
  future collection requires retained data.

## Adding a SQLite migration

1. Update `apps/desktop/src/main/database/schema.ts`.
2. Run `pnpm run db:generate:local` from `apps/desktop`.
3. Review the generated SQL, snapshot, and journal under `database/migrations/drizzle`.
4. Give the generated file a stable, descriptive name before the migration is released.
5. Keep statements idempotent where SQLite supports it.
6. Add a migration-runner regression test for the observable schema or data transition.
7. Run the desktop service tests, desktop type check, and main-process production build.

Regenerate the latest draft when its schema changes. Test a replacement draft with a disposable local cache. A released migration always needs a new version for corrections.

## Adding an IndexedDB migration

1. Append a higher version to `indexedDBMigrations.ts`.
2. Keep the migration synchronous so it remains inside `onupgradeneeded`'s active transaction.
3. Use the supplied version-change transaction for data-preserving object-store transformations.
4. Add a regression test for both the upgrade boundary and the resulting store behavior.
