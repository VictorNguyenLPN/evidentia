# Evidentia Web system specification

Draft for review, covering Web development after `evidentia-v0.1.0-beta.1`.

Evidentia supports Vietnamese legal research. A researcher can ask questions in a conversation, organize related work, read curated legal documents, and manage private materials. The first legal research milestone focuses on Vietnamese criminal law. Its intended outcome is a reader who can check a legal claim against the relevant provision and the version applicable to their facts.

The baseline requirements below describe behavior present in the development checkout. The legal research milestone defines additional behavior to implement and verify. Each requirement has a stable ID and a check with an observable result.

## Scope and actors

| Actor                | Tasks and access                                                                                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Researcher           | Sign in, use the Legal Agent, browse Public Laws, manage their own documents, and select eligible service models. This includes both general and legally trained readers.                                         |
| System administrator | Manage platform accounts, provider credentials, enabled models and recommended service models. Inspect system and database status and run Public Laws indexing.                                                   |
| Deployment operator  | Configure infrastructure and provider integrations, apply migrations, and run the audited pilot import against the intended local environment. Corpus review and publishing responsibilities still need an owner. |

Public Laws is a read-only corpus shared across signed-in accounts. My documents is scoped to the personal account. The two surfaces have separate stores and access rules. Public Laws catalogue entries can include metadata without full text. An embedding inventory describes indexing coverage and has its own meaning independent of legal effect or corpus approval.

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

The Web client uses the application API for authenticated data and model operations. PostgreSQL stores accounts, conversations, document data, and vector indexes. Object storage holds uploaded files. The server owns provider configuration and dispatches model requests. Eligible request inputs may be processed by the configured external AI provider.

| Interface                                                                              | Contract                                                                                                            |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `/`                                                                                    | Opens the default Legal Agent conversation workspace for the active scope.                                          |
| `/public`, `/public/:lawId`                                                            | Open the shared catalogue and law reader for signed-in users. Workspace-prefixed entry points read the same corpus. |
| `/private`, `/private?item=<id>`                                                       | Open My documents and a selected item. A workspace-prefixed entry point resolves to the personal scope.             |
| `/settings/service-model`                                                              | Lets a researcher choose eligible models or use the system recommendation.                                          |
| `/admin`, `/admin/users`, `/admin/provider`, `/admin/service-model`, `/admin/database` | System administration surfaces. Privileged operations are authorized by the server.                                 |

## Baseline requirements

### Research workspace and libraries

| ID      | Requirement                                                                                                                                                | How to verify                                                                                                                                      |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| CHAT-01 | Open the default Legal Agent at the root and let a researcher reopen, search, rename, archive, and pin their conversations.                                | Send a message, reload, reopen it from history, then exercise each history action.                                                                 |
| CHAT-02 | Let a researcher group conversations into optional projects. A project's first message creates its conversation.                                           | Create a project, send its first message, and verify the conversation appears in that project while existing conversations retain their locations. |
| LAW-01  | Let signed-in researchers find shared documents by title or identifier, filter by type or effect status, and open a law by its stable document ID.         | Search and filter the catalogue, open a result, and revisit the same link with a second signed-in account.                                         |
| LAW-02  | Show the stored legal structure, available dates, effect metadata, and source link in the reader. Display missing information as unknown or unavailable.   | Open a document with full text and one with incomplete metadata. Verify the source link and available section navigation for the first.            |
| DOC-01  | Let authorized researchers upload files, create pages, and open personal documents. Allow chunking and embedding to be started independently after upload. | Upload a file and create a page. Confirm the upload is available before indexing. Start chunking, then embedding, and inspect each state.          |
| DOC-02  | Move deleted files, pages, knowledge bases, and projects to Trash with a restore path.                                                                     | Delete and restore a fixture of each type under its original account or scope.                                                                     |
| DOC-03  | Limit private document access to the permitted account or an explicitly shared item.                                                                       | Request a private item with a second account. Then check that an active share link opens only the item it grants access to.                        |

### Administration and model operation

| ID     | Requirement                                                                                                                                                                                                                                        | How to verify                                                                                                                                                                                              |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ADM-01 | Require the current system administrator role for admin operations. Permit admins to search accounts, change roles, and permanently delete another account after confirmation.                                                                     | Exercise the three actions with a disposable account. Verify an ordinary account receives a denial from the admin API.                                                                                     |
| ADM-02 | Show independent application API and PostgreSQL checks, their check times, and any inspected vector indexes that need attention. Report checks that could not be verified.                                                                         | Probe each service, simulate a failed response or an unavailable index inventory, and confirm the other check can still report its own result.                                                             |
| ADM-03 | Let admins inspect PostgreSQL storage, vector coverage by model configuration, and graph link integrity. Limit planner statistics updates to tracked tables and authorized database roles.                                                         | Compare displayed values with a fixture database. Attempt an update for a non-tracked table and under a database role with insufficient privileges.                                                        |
| ADM-04 | Let admins create missing Public Laws embeddings for an eligible model and pause or resume between batches. Count a document as fully embedded for a configuration only when all its chunks have a vector for that provider, model, and dimension. | Pause a run, resume it, and compare counts before and after. Confirm a repeated run skips existing vectors and partial configurations are shown as incomplete.                                             |
| AI-01  | Let system administrators configure providers and enable models. Expose the enabled catalogue to researchers while provider credentials stay server-side.                                                                                          | Enable a model, open a researcher account, and inspect the catalogue and response payload. Verify the same account cannot mutate provider configuration or read stored secrets.                            |
| AI-02  | Allow an admin to recommend eligible models for LLM, Flash, Embedding, and Decision tasks. An available explicit choice takes priority over the system recommendation. Resetting the recommendation returns that task to automatic selection.      | Set a recommendation, verify it is offered to an account using the default, choose another compatible model, and verify that choice has priority. Clear the recommendation and verify automatic selection. |

### Quality and access controls

| ID     | Requirement                                                                                                                                                                                      | How to verify                                                                                                                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SEC-01 | Apply access rules at the API and data boundary for private content, administrative operations, and the shared corpus. The Legal Agent's tool policy allows read-only knowledge-base operations. | Call representative endpoints under two identities and in personal and workspace scopes. Exercise an allowed knowledge read and confirm that unrelated or mutating tools are denied by the Legal Agent policy. |
| UX-01  | Keep the core flows usable on desktop and narrow Web layouts, with keyboard-operable controls, visible focus, and distinct loading, empty, and error feedback.                                   | Cover conversation, law reading, private upload, and administration on desktop and mobile widths. Use the keyboard for essential actions and check each async state.                                           |

The repo includes an [audited pilot importer](../../scripts/importCriminalLawsPilot/README.md) for three selected criminal-law records. It requires a matching source archive and audit input. The app can display curated records and index eligible text. Current catalogue lookup uses stored document metadata. The catalogue and embedding inventory do not supply the version-aware Legal Agent retrieval described below.

## Legal research milestone

| ID     | Requirement                                                                                                                                                                                                                                                                                                        | How to verify                                                                                                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| COR-01 | Publish an identifiable corpus revision with declared topic and date coverage, an update date, and known gaps. Keep official source snapshots, checksums, normalized document revisions, and addressable articles, clauses, and points traceable. Keep source text recoverable independently of retrieval indexes. | Pick a returned provision and trace it from its document revision to its source snapshot. Verify that a record with an unresolved extraction error is withheld from publication.   |
| COR-02 | Record validated amendment, supplement, replacement, repeal, and reference relationships with effective dates, affected provision locations, and source evidence.                                                                                                                                                  | Review examples of a full and a partial change. Verify that an unreviewed model extraction cannot alter the published relationship data.                                           |
| RET-01 | Combine identifier and provision lookup, keyword search, and semantic retrieval. Filter by publication, approved domain, and the requested time scope. Keep each result tied to a document revision and provision.                                                                                                 | Run reviewed cases for exact article lookup, paraphrases, and a term shared by multiple revisions. Verify eligible results are deduplicated and preserve their source locations.   |
| RET-02 | Identify candidate provisions using material facts, effective dates, and transitional rules. Treat ambiguous and unknown applicability as unresolved.                                                                                                                                                              | Ask the same question for dates on opposite sides of an amendment, then omit the decisive date. Verify the evidence changes and the system asks for the missing fact where needed. |
| ANS-01 | Answer in Vietnamese and attach citations that open the exact supporting text, document revision, provision, and official source. Label quoted text, explanation, and material assumptions.                                                                                                                        | Follow each material citation in a reviewed answer and check that the passage supports the claim. Reopen the citation after a new revision is published.                           |
| ANS-02 | Expose missing or conflicting evidence and out-of-scope questions. Ask for decisive missing facts or withhold a conclusion when the reviewed evidence is insufficient.                                                                                                                                             | Run supported, conflicting, incomplete, and out-of-scope examples and compare the responses with reviewer judgments.                                                               |
| PUB-01 | Allow authorized reviewers to validate, index, and publish an identified corpus revision. Retain the previous published revision through a failed preparation or indexing run.                                                                                                                                     | Inject an indexing failure. Verify public reads still use the previous revision. Retry publication and confirm public reads switch once, while prior citation targets resolve.     |
| PUB-02 | Check configured official sources on an agreed schedule and stage detected changes for review. Record the last successful check and show failed checks as failures.                                                                                                                                                | Replay an identical update, then simulate a source outage. Verify duplicate staging is prevented and the prior successful check time is retained.                                  |
| PUB-03 | Let a researcher propose a missing document with an official source and reason. Track the evidence, submitter, reviewer, decision date and reason. Link duplicate proposals and send material changes back for review. Expose only published data through public reads and retrieval.                              | Submit, revise, and review a proposal. Verify pending and rejected records are absent from direct reads, search, citations, and agent context.                                     |
| OPS-01 | Bound legal research requests, agent steps, and model spending. Let authorized operators trace an answer to the model, corpus revision, evidence, errors, and available usage and latency metrics.                                                                                                                 | Hit each agreed limit using a controlled fixture. Inspect the resulting answer trace and verify the observable stop or error behavior.                                             |

### Milestone acceptance

Use a reviewed evaluation set containing exact provisions, semantic queries, time-dependent changes, missing facts, conflicting sources, and out-of-scope cases. Measure retrieval relevance, citation support, version and applicability correctness, and handling of insufficient evidence. Record the corpus revision, model configuration, test set, and results together. Set numerical thresholds after establishing the reviewed baseline. Treat critical access-control, incorrect-source, and data-loss defects as release blockers for the affected flows.

Open decisions include the approved corpus and source authorities, the treatment of historical and transitional cases, reviewer ownership and update cadence, the intended sign-in and proposal eligibility rules, and deployment limits for latency, throughput, and model spend. Version comparison, change timelines, saved or exported answers, and alerts can be evaluated after the core milestone.

## Verification references

| Requirements          | Repository evidence or check entry point                                                                                                                                                                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CHAT-01, CHAT-02      | [Conversation journeys](../../e2e/src/features/journeys/agent), [project conversation creation tests](../../apps/server/src/routers/lambda/projectWorkingDirectory.createProjectTopic.test.ts)                                                                                                                                      |
| LAW-01, LAW-02        | [Catalogue tests](../../src/features/SharedLegal/Catalogue.test.tsx), [reader tests](../../src/features/SharedLegal/DocumentReader.test.tsx), [shared read model tests](../../packages/database/src/models/__tests__/legalDocument.test.ts), [read authorization tests](../../apps/server/src/routers/lambda/legalDocument.test.ts) |
| DOC-01 through DOC-03 | [Private library](../../src/features/ResourceLibraries/PrivateLibrary.tsx), [project Trash tests](../../apps/server/src/routers/lambda/__tests__/trash.projectFilter.test.ts), [file sharing tests](../../apps/server/src/routers/lambda/fileShare.test.ts)                                                                         |
| ADM-01 through ADM-04 | [Admin API tests](../../apps/server/src/routers/lambda/admin.test.ts), [database diagnostics tests](../../apps/server/src/routers/lambda/adminDatabase.test.ts), [embedding ingest tests](../../apps/server/src/services/admin/publicLawIngest.test.ts)                                                                             |
| AI-01, AI-02, SEC-01  | [Managed AI tests](../../apps/server/src/services/managedAi.test.ts), [service model tests](../../apps/server/src/services/systemAgent/serviceModels.test.ts), [Web surface policy tests](../../src/const/legalPolicy.test.ts)                                                                                                      |
| UX-01                 | Desktop and narrow-screen walkthrough in the local Web app using the actions above. See the [UI principles](../../DESIGN.md).                                                                                                                                                                                                       |

## Release history

Keep this Markdown file on `main` as the maintained system specification. Update the affected requirement IDs in the same pull request as a change in behavior, along with the corresponding check. Preserve IDs across wording changes so PRs, tests, and release notes can link to the same requirement over time.

At release time, use the Evidentia release tag on the commit that contains the code and its specification. Link to the file at that tag in the release notes. The notes summarize changed requirements, migrations or compatibility changes, and known limitations. For a legal research release, record the corpus revision and model configuration used for acceptance independently of the software tag. If reviewers need an offline PDF or a hosted version for a supported release, generate it from the tagged Markdown.

```sh
git log -p --follow -- docs/development/evidentia-system-specification.md
git show <release-tag>:docs/development/evidentia-system-specification.md
git show evidentia-v0.1.0-beta.1:docs/development/evidentia-product-scope.md
```

The existing beta tag contains the earlier product scope. The new specification first applies to a future tag that includes this file.

## References

- NASA's handbook gives a checklist for clear, uniquely identifiable and verifiable requirements. Its verification matrix connects each requirement to a check. [NASA Systems Engineering Handbook, appendices C and D](https://www.nasa.gov/reference/system-engineering-handbook-appendix/).
- The Kubernetes sidecar proposal connects its use cases and scope with failure tests, upgrade behavior, and advancement criteria. [Kubernetes KEP-753](https://github.com/kubernetes/enhancements/blob/master/keps/sig-node/753-sidecar-containers/README.md).
- Matrix publishes a versioned specification and change notes linked to the source revision. GitHub releases use Git tags to identify points in repository history. [Matrix v1.19 specification](https://spec.matrix.org/v1.19/), [Matrix v1.19 change log](https://spec.matrix.org/v1.19/changelog/v1.19/), [GitHub releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases).
