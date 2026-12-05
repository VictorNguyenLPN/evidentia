---
name: backend
description: Change Evidentia server services, tRPC procedures, Redis access, database queries or migrations.
---

# Evidentia backend and database

## Ownership and trust boundaries

Business logic lives in `apps/server/src`; `src/app/(backend)` contains thin transport shells. Follow the domain's router/service/module separation. Add typed tRPC procedures to the existing owning router, not a parallel endpoint layer.

Validate request input and authenticate/authorize at the boundary. Scope reads and writes by the current user/workspace; never trust a caller-supplied owner ID. Preserve membership checks and test isolation. Keep secrets server-side and return actionable, typed errors without exposing sensitive details.

Business Redis access goes through domain methods in `apps/server/src/services/redis`. Its service owns keys, TTL and consistency. `modules/Redis` supplies transport; do not introduce direct business cache access or leak generic claim helpers across this boundary.

## Queries and schema

Use existing Drizzle schemas/models/repositories under `packages/database`. Use parameterized APIs, select only needed fields and inspect indexes/query shape for potentially large lists. Keep pagination bounded and avoid per-row queries. Enforce race-sensitive constraints in the database; use transactions for changes that must commit together.

Prefer text columns typed through `.$type<UnionType>()` for extensible domains over fixed PostgreSQL enums. Keep relations and inferred types aligned with callers. A schema change must include the owning migration and affected model/fixture updates.

## Migrations

Read the database package scripts and existing migration format before generating a migration. Use its configured generation command and review the emitted SQL and metadata; do not hand-edit generated snapshots or rewrite an applied migration.

Plan existing-data behavior: defaults, nullability, constraints, backfills and rollback/recovery. Separate destructive changes and expensive backfills from ordinary requests. Use the current project's index/concurrency migration pattern where needed; a production-sized operation must not be assumed safe from a tiny fixture.

Apply only to the intended development/test database. No reset, data deletion or production rollout is authorized by a request to edit schema code. Document operational steps and anything not exercised.

## Validation

Update all callers when contracts change. Add meaningful tests for query behavior, user/workspace isolation, rollback and error paths relevant to the change. Use the owning package's test configuration. For an API change with a visible outcome, also inspect that outcome in the actual app through `acceptance`.

Agent runtimes and model adapters remain ordinary product code: inspect their existing implementation and tests for a task rather than starting an external model benchmark or hosted operational workflow.
