# Evidentia Web system specification

## Scope and actors

| Actor                | Tasks and access                                                                                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User                 | Sign in, use the Legal Agent, browse Public documents, manage their own documents, and select eligible service models. This includes both general and legally trained readers.                                    |
| System administrator | Manage platform accounts, provider credentials, enabled models and recommended service models. Inspect system and database status and run Public Laws indexing.                                                   |
| Deployment operator  | Configure infrastructure and provider integrations, apply migrations, and run the audited pilot import against the intended local environment. Corpus review and publishing responsibilities still need an owner. |

- In **Public documents**, signed-in users can browse a shared, read-only corpus. Some records have metadata only. Embedding coverage tracks indexing separately from legal effect and corpus approval.
- In **Spaces**, My documents lists owned content. Shared with me lists direct grants and items the user opened through an active public link. Anyone with an active public link can view the item.
- A direct **Editor** grant can change a web page's title and content. Owners have Full access to uploaded files and recipients have Read-only access.
- With workspace integration enabled, document links keep the active workspace scope.

Criminal procedure, expanded historical coverage, case law, and additional legal domains require a separate scope decision. General platform automation, device tools, media generation, and the marketplace are outside the Evidentia Web research scope.

## System boundary and interfaces

```mermaid
flowchart LR
    Researcher --> Web[Evidentia Web]
    Administrator --> Web
    Web --> Server[Application API and agent runtime]
    Operator --> Import[Audited local pilot import]
    Import --> Postgres[(PostgreSQL and pgvector)]
    Server --> Postgres
    Server --> Storage[(Object storage)]
    Server --> Redis[(Redis)]
    Server --> Provider[Configured AI providers]
```

- The Web client calls the application API for authenticated data and model operations.
- PostgreSQL stores accounts, conversations, documents, and vector indexes. Object storage keeps uploaded files.
- The server manages provider configuration and sends eligible inputs to the configured AI provider.

| Interface                                                                     | Contract                                                                                                            |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `/`, `/?chat=:id`, `/?project=:id`, `/?project=:id&chat=:id`                  | Opens a new or saved chat, optionally in a project. Old `?topic=` links redirect to `?chat=`.                       |
| `/public-documents`, `/public-documents/:lawId`                               | Open the shared catalogue and law reader for signed-in users. Workspace-prefixed entry points read the same corpus. |
| `/spaces`, `/spaces?item=<id>`                                                | Open Spaces and a selected item. A workspace-prefixed entry point resolves to the personal scope.                   |
| `/spaces?type=:category`                                                      | Filters My documents by type. Add `view=shared` to filter the Shared with me tab.                                   |
| `/:workspaceSlug/spaces/pages/:id`, `files/:id` under the same Spaces prefix  | Scoped document and file views. Page permissions live under `pages/:id/permission`.                                 |
| `/resource/*`, `/page/*`                                                      | Existing document bookmarks redirect into Spaces.                                                                   |
| `/:workspaceSlug/settings`                                                    | Opens the supported workspace profile tab.                                                                          |
| `/eval`                                                                       | Evaluations with experiment, dataset, case, benchmark and run detail views.                                         |
| `/share/file/:shareId`, `/share/file/:shareId/download`                       | Read or download the explicitly shared file. Private `/f/:id` previews require file access.                         |
| `/settings/service-model`                                                     | Lets a researcher choose eligible models or use the system recommendation.                                          |
| `/`, `/users`, `/provider`, `/service-model`, `/database` on the Admin origin | System administration surfaces. Privileged operations are authorized by the server.                                 |
| `/operations`, `/audit-log` on the Admin origin                               | Review background jobs and administrator changes.                                                                   |

## Baseline requirements

### Research workspace and libraries

| ID      | Requirement                                                                                                                          | How to verify                                                                                                                                                                      |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CHAT-01 | Open the Legal Agent at the root. Users can search, reopen, rename, archive, and pin their chats.                                    | Send a message, reload, open it from history, and try each history action.                                                                                                         |
| CHAT-02 | Keep temporary chats out of history. Save ordinary conversations under the selected project.                                         | Send a temporary chat and check history after reload. Start a saved chat from a project and check its membership.                                                                  |
| LAW-01  | Search the catalogue by title or document number. Filter catalogue records, save favorites, and download available text as Markdown. | Search a Vietnamese title with and without diacritics, then search by document number. Open a result and return to the same search. Compare the download with the selected record. |
| LAW-02  | Show legal structure, dates, effect, and source. Mark unavailable data as unknown or missing.                                        | Check the source link and section navigation on a full record. Open a record with metadata only and check the source action.                                                       |
| DOC-01  | Authorized users can upload files, create pages, and open personal documents. Chunking and embedding run separately.                 | Open the upload before indexing. Run chunking and embedding separately and check each state.                                                                                       |
| DOC-02  | Move deleted files, pages, knowledge bases, and projects to Trash with a restore action. Open the personal Trash from Spaces.        | Open Trash from Spaces. Delete and restore each type in its original account or scope.                                                                                             |
| DOC-03  | Restrict private items to owners and recipients. Share files for reading and grant page editing directly.                            | Use a second account to test denial, grant, editing, and revocation.                                                                                                               |

### Administration and model operation

| ID     | Requirement                                                                                                                                                                             | How to verify                                                                                                       |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| ADM-01 | Require the current admin role. Admins can search accounts, change roles, and permanently delete another account after confirmation.                                                    | Try each action on a disposable account. Verify the admin API denies an ordinary account.                           |
| ADM-02 | Report API and PostgreSQL checks independently with their times. Flag vector indexes that need attention and checks that could not run.                                                 | Simulate a failed service check or unavailable index inventory. Confirm the other check still reports.              |
| ADM-03 | Show PostgreSQL storage, vector coverage by model, and graph link integrity. Restrict planner updates to tracked tables and allowed DB roles.                                           | Compare against fixture data. Try an untracked table and a role without permission.                                 |
| ADM-04 | Let admins pause and resume missing Public Laws embeddings between batches. Count a document as complete when every chunk has a vector for the selected provider, model, and dimension. | Pause, resume, and repeat a run. Check that existing vectors are skipped and partial documents stay incomplete.     |
| AI-01  | Let admins configure providers and enable models. Show researchers the enabled catalogue and keep credentials server-side.                                                              | Enable a model. As a researcher, check the catalogue, denied provider edits, and the response payload.              |
| AI-02  | Let admins recommend eligible LLM, Flash, Embedding, and Decision models. An eligible explicit choice wins. Clearing a recommendation restores automatic selection.                     | Set a recommendation, choose an eligible alternative, then clear the recommendation and verify automatic selection. |
| AI-03  | Route user requests using provider credentials managed by system administrators.                                                                                                        | Open chat and service models as a researcher, then check the model and provider recorded for a handled request.     |

Public Laws ingest prepares replacement chunks from the document body and reuses vectors for unchanged text. Search uses the published index until the replacement has complete coverage for the selected embedding configuration.

### Quality and access controls

| ID     | Requirement                                                                                                                                                                                      | How to verify                                                                                                                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SEC-01 | Apply access rules at the API and data boundary for private content, administrative operations, and the shared corpus. The Legal Agent's tool policy allows read-only knowledge-base operations. | Call representative endpoints under two identities and in personal and workspace scopes. Exercise an allowed knowledge read and confirm that unrelated or mutating tools are denied by the Legal Agent policy. |
| UX-01  | Keep the core flows usable on desktop and narrow Web layouts, with keyboard-operable controls, visible focus, and distinct loading, empty, and error feedback.                                   | Cover conversation, law reading, private upload, and administration on desktop and mobile widths. Use the keyboard for essential actions and check each async state.                                           |

The [shared corpus importer](../../scripts/importCriminalLawsPilot/README.md) loads structured legal documents. The public reader renders their document bodies, and the admin ingest job derives retrieval chunks from the same document hierarchy before embedding. The public catalogue search matches titles and document numbers. Version-aware Legal Agent retrieval is a separate milestone.

## Legal research milestone

| ID     | Requirement                                                                                                                                                                                                                                  | How to verify                                                                                                                 |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| COR-01 | Publish a named corpus revision with topic and date coverage, update date, and known gaps. Trace articles, clauses, and points to normalized revisions and official snapshots with checksums. Preserve the source outside retrieval indexes. | Trace a provision to its source snapshot. Confirm a record with an unresolved extraction error stays unpublished.             |
| COR-02 | Record validated amendments, supplements, replacements, repeals, and references. Include effective dates, affected provisions, and source evidence.                                                                                          | Inspect a full and a partial change. Confirm unreviewed model output cannot change published relationships.                   |
| RET-01 | Combine identifier and provision lookup, keyword search, and semantic search. Filter by publication, approved domain, and requested dates. Return the revision and provision.                                                                | Test article lookup, paraphrases, and a term shared by revisions. Check deduplication and source locations.                   |
| RET-02 | Use key facts, effective dates, and transitional rules to find candidate provisions. Keep unclear applicability unresolved.                                                                                                                  | Ask about dates before and after an amendment. Omit the decisive date and check how the evidence and follow-up change.        |
| ANS-01 | Answer in Vietnamese. Cite the exact passage, provision, revision, and official source. Label quotes, explanations, and material assumptions.                                                                                                | Check that each material citation supports the claim. Reopen it after a new revision is published.                            |
| ANS-02 | Show missing or conflicting evidence and out-of-scope questions. Ask for decisive facts or withhold a conclusion when evidence is insufficient.                                                                                              | Compare supported, conflicting, incomplete, and out-of-scope answers with reviewer judgments.                                 |
| PUB-01 | Let authorized reviewers validate, index, and publish an identified revision. Keep the previous revision available if preparation or indexing fails.                                                                                         | Simulate indexing failure, then retry. Confirm the public revision switches once and prior citations still resolve.           |
| PUB-02 | Check configured official sources on schedule. Stage changes for review and record the last successful check and any failures.                                                                                                               | Replay an update and simulate an outage. Check for duplicates and confirm the last success time is retained.                  |
| PUB-03 | Let researchers propose a missing document with an official source and reason. Track evidence, submitter, reviewer, decision date, and reason. Link duplicates and review material edits again.                                              | Submit, revise, and review a proposal. Confirm direct reads, search, citations, and agent context expose only published data. |
| OPS-01 | Limit requests, agent steps, and model spend. Let authorized operators trace the model, corpus revision, evidence, errors, usage, and latency.                                                                                               | Hit each limit in a controlled fixture. Check the trace and resulting stop or error state.                                    |

### Milestone acceptance

1. Use reviewed cases for exact provisions, semantic queries, changes over time, missing facts, source conflicts, and out-of-scope requests.
2. Measure retrieval relevance, citation support, version and applicability correctness, and how the system handles insufficient evidence.
3. Record the test set, corpus revision, model configuration, and results together. Set numerical thresholds after reviewing the baseline.

Block release of the affected flows for critical access-control, wrong-source, or data-loss defects.

Decide the corpus scope and official sources, treatment of historical and transitional cases, reviewers and update cadence, sign-in and proposal eligibility, and deployment limits.

Consider version comparison, change timelines, saved or exported answers, and alerts after this milestone.

## Verification references

| Requirements          | Repository evidence or check entry point                                                                                                                                                                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CHAT-01, CHAT-02      | [Conversation journeys](../../e2e/src/features/journeys/agent), [project conversation creation tests](../../apps/server/src/routers/lambda/projectWorkingDirectory.createProjectTopic.test.ts)                                                                                                                                      |
| LAW-01, LAW-02        | [Catalogue tests](../../src/features/SharedLegal/Catalogue.test.tsx), [reader tests](../../src/features/SharedLegal/DocumentReader.test.tsx), [shared read model tests](../../packages/database/src/models/__tests__/legalDocument.test.ts), [read authorization tests](../../apps/server/src/routers/lambda/legalDocument.test.ts) |
| DOC-01 through DOC-03 | [Private library](../../src/features/ResourceLibraries/PrivateLibrary.tsx), [project Trash tests](../../apps/server/src/routers/lambda/__tests__/trash.projectFilter.test.ts), [file sharing tests](../../apps/server/src/routers/lambda/fileShare.test.ts)                                                                         |
| ADM-01 through ADM-04 | [Admin API tests](../../apps/server/src/routers/lambda/admin.test.ts), [database diagnostics tests](../../apps/server/src/routers/lambda/adminDatabase.test.ts), [embedding ingest tests](../../apps/server/src/services/admin/publicLawIngest.test.ts)                                                                             |
| AI-01, AI-02, SEC-01  | [Managed AI tests](../../apps/server/src/services/managedAi.test.ts), [service model tests](../../apps/server/src/services/systemAgent/serviceModels.test.ts), [Web surface policy tests](../../src/const/legalPolicy.test.ts)                                                                                                      |
| AI-03                 | [Provider selection tests](../../apps/server/src/routers/lambda/serviceModelProvider.test.ts), [managed AI tests](../../apps/server/src/services/managedAi.test.ts)                                                                                                                                                                 |
| UX-01                 | Desktop and narrow-screen walkthrough in the local Web app using the actions above. See the [UI principles](../../DESIGN.md).                                                                                                                                                                                                       |

## Release history

Update the affected requirements and checks in the same PR as the behavior change. Keep existing IDs stable so PRs, tests, and release notes can refer to them.

- Tag the commit that contains the release code and specification. Link the release notes to the specification at that tag.
- Summarize changed requirements, migrations, compatibility changes, and known limits.
- For a legal research release, record the corpus revision and model configuration used for acceptance. Generate any requested PDF or hosted copy from the tagged Markdown.

```sh
git log -p --follow -- docs/development/evidentia-system-specification.md
git show <release-tag>:docs/development/evidentia-system-specification.md
git show evidentia-v0.1.0-beta.1:docs/development/evidentia-product-scope.md
```

Beta.1 preserves the earlier product scope. The [beta.2 release notes](../releases/0.1.0-beta.2.md) cover the workspace, administration, and database changes described in this specification.

## References

- NASA's handbook gives a checklist for clear, uniquely identifiable and verifiable requirements. Its verification matrix connects each requirement to a check. [NASA Systems Engineering Handbook, appendices C and D](https://www.nasa.gov/reference/system-engineering-handbook-appendix/).
- The Kubernetes sidecar proposal connects its use cases and scope with failure tests, upgrade behavior, and advancement criteria. [Kubernetes KEP-753](https://github.com/kubernetes/enhancements/blob/master/keps/sig-node/753-sidecar-containers/README.md).
- Matrix publishes a versioned specification and change notes linked to the source revision. GitHub releases use Git tags to identify points in repository history. [Matrix v1.19 specification](https://spec.matrix.org/v1.19/), [Matrix v1.19 change log](https://spec.matrix.org/v1.19/changelog/v1.19/), [GitHub releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases).
