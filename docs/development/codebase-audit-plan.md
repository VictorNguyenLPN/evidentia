# Evidentia codebase audit and adjustment plan

Evidentia is a multi-user legal research workspace. The main flows are signing in, opening a project or chat, attaching private or public materials, retrieving Vietnamese legal evidence, and administering accounts, models, and corpus indexing.

Fix the committed API-key policy regression, migration target selection, and CI test selection first. Before enabling the in-progress hybrid search by default, make a completed retrieval branch survive a slow sibling, bound library attachments, and measure the cost of keyword search on the packaged Web app.

## Scope and evidence

- Reviewed branch `chore/hehe` at `fd8e038056`, with `origin/main` at `6ced70a6da` and merge base `7df77b2570`. The working snapshot contained 124 modified tracked files plus untracked work. Findings say where the relevant behavior exists.
- Inventoried 24,452 tracked paths, including 312 files in `scripts/` and `.agents/scripts/`, and 245 SQL migrations. Traced the active Web, Admin, API authorization, chat and attachment, corpus, database, worker, and deployment paths. Inspected script entry points, callers and tests for imports, migration, search maintenance, build, and CI.
- Used the supported Web and deployment boundary to prioritize depth. Assumed multiple researchers, a shared public corpus, and background ingest running while users search. Used local synthetic concurrency of four to establish a measurement point. Actual production load and corpus sizes remain to be measured. [System specification](evidentia-system-specification.md)

## Fix before rollout

### 1. Register API-key rules for every active namespace

**Committed. Failing test.** The Lambda coverage test reports `admin` and `personalResourceShare` as uncategorized. The middleware denies unknown namespaces for restricted keys. Session access and the system-admin role check follow their existing paths. [Coverage test](../../apps/server/src/routers/lambda/__tests__/apiKeyScopeCoverage.test.ts#L26) · [Scope table](../../packages/const/src/apiKeyScope.ts#L237) · [Middleware](../../packages/trpc/src/lambda/middleware/apiKeyScope.ts#L15) · [Admin role check](../../apps/server/src/routers/lambda/admin.ts#L49)

Make both rules explicit. Keep Admin blocked for restricted keys. For personal sharing, preserve the current deny behavior unless restricted-key access is a supported requirement. If it is, map read and write operations separately and retain owner and workspace checks. Run namespace coverage whenever a router is added or changed.

**Acceptance.** The failed test passes. A restricted key cannot reach Admin, and a non-admin session still fails the role check. Personal sharing remains confined to the authorized owner or viewer.

### 2. Give migration commands a predictable database target

**Committed. Reproduced with synthetic environment values.** The local migration launcher reads environment-specific files with `override: true`. An explicit shell `DATABASE_URL` can therefore be replaced by the repo's local value. This can migrate a different database when an operator intends to use a scratch target. The development launcher already preserves explicit shell values while layering local defaults. [Migration launcher](../../scripts/migrateServerDB/index.ts#L15) · [Dev environment loading](../../scripts/devStartupSequence.mts#L128)

Use the development launcher's precedence in the migration launcher and retain the role separation in the Docker entry point. Report the selected host and database without credentials before connecting. Preserve the existing no-database desktop behavior where it applies.

**Acceptance.** A fixture with different shell and file targets connects only to the explicit target. A fixture with no shell override still takes the development file's target. Test selection with synthetic credentials and a mocked connector.

### 3. Test the full change range in CI

**Committed. Reproduced with consecutive local commits.** CI selects added and modified paths using `HEAD^1 HEAD` on every event. A multi-commit push can omit earlier changes, and the selected path filter excludes renamed and deleted paths. A two-commit comparison in this checkout yielded 72 added or modified paths, while the last commit alone yielded six. The repo checker resolves related tests by file and scenario naming, so router changes can also miss the shared namespace test in finding 1. [CI workflow](../../.github/workflows/ci.yml#L33) · [Related-test routing](../../.agents/scripts/check/index.ts#L154)

Use the event's base and head for push and pull requests, fetch the needed refs, and test renames and removals via their affected surviving modules or the appropriate fixed smoke suite. Run cross-cutting authorization and product smoke tests on their corresponding path boundaries. Run the existing Web build on changes to build entry points and route gates before publishing an image.

**Acceptance.** Use a fixture with two commits, a rename, and a deletion. CI selects the affected suites and handles a missing base visibly. A change adding an unmapped router fails CI. A docs-only change uses the existing skip rules.

### 4. Preserve usable legal evidence when one search branch stalls

**Working-tree hybrid deadline and committed Decision fallback.** Hybrid retrieval waits for both branches in `Promise.allSettled`. In an isolated probe of the current function, keyword returned a hit but dense was still pending when the outer deadline expired. The outer timeout discarded the hit. Dense-fast and keyword-slow can fail the same way during index construction. Decision-model errors also return `unavailable` without the missing-evidence context used when retrieval fails. [Hybrid search](../../apps/server/src/services/publicLaw/search.ts#L231) · [Decision and retrieval deadlines](../../apps/server/src/services/publicLaw/chatContext.ts#L156) · [Retrieval failure fallback](../../apps/server/src/services/publicLaw/chatContext.ts#L281)

Use a bounded deadline for each branch and retain completed evidence when the other branch fails or times out. Continue to honor caller cancellation. Apply the missing-evidence guidance when Decision is unavailable, while keeping the explicit skip case separate.

**Acceptance.** Cover each fast/slow direction with fake time, both branches failing, a client cancelling, and Decision being unavailable. Verify that the answer retains valid citations when one branch succeeds and communicates uncertainty when evidence cannot be verified.

### 5. Bound documents attached to chat and keep text within its prompt boundary

**Committed formatter, expanded by working-tree Library Picker. Confirmed data path.** The picker loads a whole law body, file result, or page into a generic text selection. The 320-character slice only supplies the preview. The rest flows through chat metadata and is interpolated as-is inside the selection markup. Long or multiple documents grow the payload before model limits apply, and document text can interfere with the surrounding markup. [Library reader](../../src/features/ChatInput/ActionBar/Plus/readLibrarySource.ts#L14) · [Selection mapping](../../src/features/ChatInput/utils/contextSelections.ts#L53) · [Prompt formatter](../../packages/prompts/src/agents/contextSelectionContext.ts#L32) · [Context injector](../../packages/context-engine/src/providers/ContextSelectionsInjector.ts#L49)

Reuse the bounded document-reference or attachment path for long content. Enforce limits per item and per turn at the server boundary as well as in the picker. Serialize text as data with the existing XML escape helper. Keep explicit structured page handling and share authorization on the server.

**Acceptance.** Exercise an oversized law, several attached files, literal markup in a document, an expired share, and ordinary short selections. Verify the saved payload and provider context remain within the budgets and the UI shows when a preview or reference is sent.

## Committed scripts and release operations

Findings 2 and 3 also belong to this workstream. Keep the existing advisory locks, private-pilot transaction, build-worker cache, and explicit Elasticsearch cleanup apply flags.

### 6. Keep import diagnostics free of document bodies

**Committed. Reproduced with a synthetic assertion.** The shared importer catches and logs the first 400 characters of an error message unless it has a `query` field. A changed-document assertion includes actual and expected payloads in that message. The private pilot also logs assertion messages. The private entry point can additionally fail after the database transaction has committed if the live input changes or writing the result file fails. [Shared importer](../../scripts/importCriminalLawsPilot/shared.ts#L62) · [Private rerun verification](../../scripts/importCriminalLawsPilot/import.ts#L128) · [Private CLI finalization](../../scripts/importCriminalLawsPilot/index.ts#L90)

Return stable failure codes and the affected document ID. Record transaction completion separately from post-commit artifact writes. On rerun, report whether the prior import already committed and whether its artifacts are complete.

**Acceptance.** Cover a changed source, a changed existing row, a failed transaction, and a result-file write failure after commit. Capture stderr to verify it contains the outcome and document ID without raw source text.

### 7. Tie deploy success to application readiness

**Committed. Verified against the Compose and workflow wiring.** The host script uses `compose up --wait`, checks container image identity, then writes `last-applied`. The app container has no health check. The GitHub workflow tests HTTPS afterward, and the runbook asks the operator to perform authenticated and network checks. A running container can therefore be marked applied before the app can serve its core authenticated operation. [Host deployment script](../../docker-compose/deploy/evidentia-deploy.sh#L38) · [App service](../../docker-compose/deploy/docker-compose.yml#L21) · [HTTPS checks](../../.github/workflows/deploy-production.yml#L69) · [Rollback runbook](../../docker-compose/deploy/CD_SETUP.md#L105)

Add a bounded local readiness probe with a lightweight database check. Keep applied and verified release states distinct, and preserve the prior verified release when checks fail. Keep rollback subject to migration compatibility.

**Acceptance.** In a disposable deployment, verify delayed startup, failed application readiness, and a healthy application. Verify a failed probe leaves the previous verified release available.

### 8. Make the runtime dependency set reproducible

**Committed. Verified in configuration.** The workspace intentionally disables lockfiles. CI installs dependencies independently, and Docker also runs a separate unversioned install of `pg`, `drizzle-orm`, and `@neondatabase/serverless` for runtime scripts. As a result, a build from the same commit can resolve a different dependency graph from the one tested by CI. Deployment also uses a floating PostgreSQL image tag. [Workspace policy](../../pnpm-workspace.yaml#L1) · [CI install](../../.github/workflows/ci.yml#L41) · [Runtime dependencies](../../Dockerfile#L55) · [PostgreSQL image](../../docker-compose/deploy/docker-compose.yml#L106)

First align the runtime script dependencies with the workspace-resolved versions and remove the independent floating resolution. Verify the migrations and search workers against that set. Evaluate a checked-in lockfile with frozen installs in a separate change that preserves existing patches and workspace policies. Pin the tested ParadeDB deploy image and make updates deliberate.

**Acceptance.** Two clean builds of one commit record the same relevant Node dependency versions and PostgreSQL image digest. CLI smoke checks cover migrations and both optional search workers from the packaged image.

### 9. Resolve pnpm launcher paths inside the StyleX snapshot

**Committed. Failing offline test reproduced twice.** Dependency fingerprinting passes a relative launcher target directly to `realpath`. pnpm 12.4.1 emits a target relative to the launcher for workspace packages. The verifier resolves it from the controller's working directory and throws `ENOENT` before comparing baseline and candidate snapshots. [Fingerprinting code](../../scripts/stylexMigration/verification/dependencies/dependencySnapshot.ts#L95) · [Offline restore test](../../scripts/stylexMigration/verification/dependencies/dependencySnapshot.test.ts#L101)

Resolve the target from the launcher's directory before applying the existing snapshot containment check. A temporary copy with that one-line change passed all 10 dependency snapshot tests, including the offline restore.

**Acceptance.** Run the existing suite from the repository root and an unrelated working directory. Relative and absolute in-snapshot targets resolve correctly. The containment check continues to reject paths outside the snapshot.

## Performance and maintenance after correctness

### 10. Remove repeated keyword-search setup from the hot path

**Working tree. Measured with the real Python worker.** Each keyword request hashes and sorts all published chunk IDs, then launches Python and loads the on-disk index. On 5,000 synthetic chunks, the worker built its index in 555 ms. With the index already built, 12 sequential requests had a 269 ms median and 407 ms maximum. With four concurrent requests, 12 calls had a 683 ms median and 789 ms maximum. A separate eight-query experiment reused one loaded index in-process and returned identical ranks and scores. Its median was 0.5 ms inside Python versus 169.5 ms per fresh process, before counting any persistent-worker communication. Neither measurement includes database or model latency. [Node worker calls](../../apps/server/src/services/publicLaw/keywordSearch.ts#L27) · [Revision query](../../packages/database/src/models/legalDocumentKeywordSearch.ts#L10) · [Python index load](../../apps/server/src/services/publicLaw/bm25s/worker.py#L34)

Start with a cheap revision marker tied to publication and reuse one in-flight index build per revision. Bound request concurrency and rebuild work. Compare startup and throughput before adopting a long-lived worker. If the measured gain warrants one, reuse the index across requests, swap it only after the replacement is ready, and preserve the usable retrieval branch when the worker is unavailable.

**Acceptance.** Compare cold and warm retrieval, concurrent queries, index publication during traffic, and worker shutdown. Record build time, median and p95, CPU and memory, and ranking parity on the same fixture. Keep corpus text and queries out of diagnostic logs.

### 11. Separate search reads from administrative corpus inventory

**Committed database work, also used by the working hybrid path. Confirmed query shape.** Dense retrieval recomputes embedding coverage and the list of provider configurations before embedding a user query. The nearest-neighbor query then computes exact cosine distances across the compatible published vectors. Catalogue browse independently deduplicates the corpus for a total and a page. The 180 ms debounce reduces requests but each distinct search still performs those reads. No live PostgreSQL timings were collected. [Dense selection](../../apps/server/src/services/publicLaw/search.ts#L191) · [Coverage query](../../packages/database/src/models/legalDocument.ts#L37) · [Vector query](../../packages/database/src/models/legalDocumentVectorSearch.ts#L149) · [Catalogue query](../../packages/database/src/models/legalDocumentCatalogue.ts#L46) · [Catalogue input](../../src/features/SharedLegal/Catalogue.tsx#L217)

Reuse the valid embedding selection for the current published revision and keep detailed coverage computation on the Admin and status paths. Measure catalogue count and page queries with PostgreSQL query plans on a disposable representative corpus. Add a normalized indexed search key or materialized catalogue only if the measured query cost calls for it.

**Acceptance.** Compare buffer reads and p95 before and after. Preserve provider disablement and revision invalidation, accent-insensitive search, deduplication, ordering and totals. Verify empty results and out-of-range pages.

### 12. Add a deterministic legal research journey and retrieval evaluation

**Committed coverage gap.** The route smoke checks whether Public Documents opens. The focused tests cover isolated retrieval, citation, scope and persistence behaviors. These do not exercise the full legal-answer journey as one contract. The system specification already defines the needed evaluation dimensions. [Route smoke](../../e2e/src/features/routes/core-routes.feature#L12) · [Existing evaluation requirements](evidentia-system-specification.md#L89)

Extend the existing Cucumber and model-mock fixtures with a small versioned corpus. Cover exact article lookup, a paraphrase, a superseded provision, a question with insufficient evidence, and opening a saved citation after reloading. Add one browser case for revoked sharing, one job case for publish and failure under concurrent reads, and reuse the existing streaming budgets to catch chat rendering regressions. Record relevance and citation validity separately from latency.

**Acceptance.** The seeded journey runs without external model credentials. It validates the cited document revision and provision, visible uncertainty, owner or viewer isolation, and citation persistence after reload. It exercises personal and workspace entry points where their permissions differ.

## Delivery order

| Order | Changes                                                                          | Exit condition                                                                                                                             |
| ----- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | API key policy, migration target, and CI range selection                         | Existing red test resolved. A CI fixture proves that the full event range and authorization gates run.                                     |
| 2     | Retrieval degradation and attachment limits                                      | Slow branches preserve completed results, payloads are bounded, and the legal journey verifies the key scenarios.                          |
| 3     | Import reporting, deploy readiness, dependency repeatability, and StyleX restore | A disposable release verifies migration target, diagnostics, readiness and recovery. The offline StyleX restore test is green.             |
| 4     | Keyword and SQL performance                                                      | Candidate changes are compared on the same corpus with ranking and behavior checks. Ship the smallest change that meets the measured need. |

Reduce code inside the touched paths by reusing the existing environment loader rules, attachment limits, and publication boundary. The 500-item catalogue `list` endpoint is marked as a compatibility API, so retire it only after confirming downstream usage. Keep the StyleX verification and Elasticsearch maintenance tools while their scripts and opt-in profiles still call them. [Catalogue compatibility method](../../packages/database/src/models/legalDocument.ts#L24) · [Workspace scripts](../../package.json) · [Optional search services](../../docker-compose/deploy/docker-compose.yml#L222)

## Checks performed

| Check                                                                                                 | Result                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Full TypeScript check and circular imports                                                            | Passed.                                                                                                                                    |
| TypeScript lint for app, tests and server                                                             | Exited successfully with warnings, including React refs during render and synchronous state updates in effects.                            |
| Focused chat, legal sources, sharing, admin, and ingest suites                                        | 78 tests passed across 10 files.                                                                                                           |
| Legal-document and message models on PGlite                                                           | 12 tests passed across three files.                                                                                                        |
| Auth, managed model and tool restrictions                                                             | 124 tests passed and the API-key namespace test failed as described in finding 1. This group discovered seven files.                       |
| Committed script suites for import, migrations, deploy config, dev startup, worker build, and cleanup | 68 tests passed across nine files.                                                                                                         |
| Committed Elasticsearch maintenance and PostgreSQL inventory                                          | 175 tests passed across seven files.                                                                                                       |
| Repo checker tests using their own configuration                                                      | 40 tests passed via `bun run check --test`.                                                                                                |
| StyleX verification using its own configuration                                                       | 19 passed, one failed and three skipped. The offline restore failure reproduced by itself. A temporary candidate passed its 10-test suite. |
| Syntax inventory                                                                                      | Parsed three committed shell files, 46 committed Python files, 10 committed Node scripts, and the working-tree BM25 worker.                |
| Isolated probes                                                                                       | Checked CI revision ranges, dotenv precedence, assertion output, hybrid timeout behavior, and BM25 timing and ranking parity.              |

Production services, live provider calls, full Docker image startup, real PostgreSQL query plans and a browser journey were outside these checks. Optional gateway or messaging integrations, historical account migrations, and generated artifacts were mapped at their boundaries. The plan identifies where deeper runtime checks are needed.

## Implementation verification

- The CI change-range fixture covers multiple commits, renames, removals and an unavailable base. API-key coverage and the offline StyleX restore pass with explicit scope rules and launcher-relative resolution.
- Migration `0244_public_law_index_revision` applied on disposable PostgreSQL using the pinned ParadeDB image. The packaged migration CLI also ran there. The bundled search reindex and cleanup status commands ran without a workspace dependency installation, and sync refused to proceed without its explicit apply flag.
- The same disposable PostgreSQL accepted an initial shared-source import and an identical rerun. A conflicting body produced the stable document ID and rollback status without exposing either version. The readiness probe passed against the running local app and failed against a closed HTTP port.
- A disposable PostgreSQL run with 5,000 chunks measured 12.952 ms and 70 shared buffer hits for the former revision hash, versus 0.020 ms and two shared buffer hits for the new revision lookup. A representative deduplicated catalogue count took 20.732 ms on 2,500 synthetic records. Catalogue indexing remains a workload decision based on measurements from a larger corpus.
- The resident keyword worker matched the one-shot worker's ranks and scores on eight fixture queries. On a separate run at concurrency four, 12 queries had a warm median of 8.32 ms and a p95 estimate of 13.38 ms. Cold build and worker startup took 6.3 seconds during that run. These figures measure a local synthetic worker, excluding PostgreSQL and model latency.
- A separate 5,000-chunk synthetic fixture profiled the Python processes directly. Index construction used 0.40 CPU seconds with a peak RSS of 62.5 MiB. Worker startup and 12 warm searches used 0.21 CPU seconds with a peak RSS of 52.8 MiB.
- The full TypeScript check, standalone E2E TypeScript check, 74 focused root tests, 11 legal data model tests on PGlite, 10 StyleX snapshot tests, and all 35 E2E runner unit tests passed.
- The build now uses a single workspace dependency resolution for application and maintenance CLI code. After an initial registry failure, an isolated copy of all 137 workspace manifests generated a 1.6 MB lockfile and passed pnpm's frozen lockfile and supply-chain validation with the final workspace policy and patches. This tested resolution only. The workspace's lockfile policy is unchanged pending validation of full frozen installs and builds.
- A full Docker build exposed a host `node_modules` symlink imported from the calculator workspace. A minimal Docker build reproduced that symlink with the former ignore rules. The corrected build context excluded it and passed the SPA build. Excluding the Python executable lookup from Turbopack tracing removed the whole-project warning. The final image reported 1.88 GB against 2.19 GB for the first successful package, and its installed Python worker built and served a search index with BM25 0.3.11 and NumPy 2.2.6.
- The first packaged app passed database migration and readiness, and all six packaged maintenance scripts passed syntax checks. The authenticated message API returned the stored citation and the revoked download returned HTTP 404. The browser revealed that a clean install of `remark-cjk-friendly` 2.3.5 broke ordinary message rendering with the workspace serializer pin. An isolated install reproduced the error and rendered the same text with 2.3.4. The workspace now pins that version, and dependency-policy changes run the Markdown regression in CI.
- The final Docker image built successfully and passed migration, readiness and the six bundled CLI syntax checks on disposable PostgreSQL. Both legal browser scenarios passed directly against that image. The reader opened the exact provision in the saved edition after reload, and the revoked link returned HTTP 404 to an anonymous request. The browser fixtures use a personal account. Focused router tests also cover the workspace catalogue boundary.
