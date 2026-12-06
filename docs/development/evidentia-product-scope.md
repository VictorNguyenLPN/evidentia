# Evidentia demo feature scope

Version: 0.2 · Date: 2026-12-05

This is the working product scope for Evidentia's first Vietnamese Legal AI
Agentic System demo. It defines the target features and priorities, rather than
claiming that they are already implemented. Removing existing code remains a
separate implementation decision.

## 1. Product purpose and audience

Evidentia is a Vietnamese-language website for asking legal questions, finding
relevant provisions, and inspecting the sources behind an answer. The initial
domain is Vietnamese criminal law.

The website serves both readers without legal training and legally trained
readers. Both audiences use the same evidence and verification pipeline;
presentation depth differs. Administrators manage the corpus and system settings
through a separate interface.

The legal corpus is shared across the system. Published legal documents are not
owned by individual visitors, conversations, or agents. Conversation state and
any future private case materials remain isolated from this shared corpus.

The supplied `CentralCriminalLaws.json` is an initial import source. Its inventory
includes criminal procedure and historical documents as well as criminal law.
Presence in the file does not automatically approve inclusion or establish current
legal validity. The administrator must declare the covered subdomains and
historical coverage before publishing the first corpus version.

## 2. First demo experience

The public interface has three main areas:

1. **Legal Q\&A:** ask a question, clarify missing facts, and receive an answer with
   inspectable legal references.
2. **Document lookup:** find and read provisions, document attributes, versions,
   and relevant amendment or replacement relationships.
3. **Scope and data information:** explain covered topics, corpus version,
   update date, and known coverage limits.

The core journey is:

```text
Question and relevant time/context
  → semantic and keyword retrieval
  → document relationship and version checks
  → selection of supporting provisions
  → answer with citations, assumptions, and unresolved points
```

Use one Legal Agent structure with one centrally managed legal configuration and
bounded retrieval and verification tools. Each conversation/run keeps its own
context, execution state, and authorization. The agent can ask follow-up questions
or search again when evidence is incomplete. Public agent creation, group-agent
orchestration, and alternative graph/device/coding-agent execution modes are outside
the first demo. The legal knowledge graph is a data source, not another agent type.

## 3. Required features for the first demo

| Feature                          | Minimum scope                                                                                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vietnamese legal Q\&A            | Understand Vietnamese questions, maintain conversation context, and ask for material missing facts or dates.                                                                                                       |
| Structured legal corpus          | Preserve document identifiers, titles, source links, legal hierarchy, version identifiers, effective dates where known, and import/update provenance.                                                              |
| Structure-aware chunks           | Link each chunk to its document version and article, clause, or point. Preserve enough surrounding context to interpret the provision.                                                                             |
| Semantic retrieval               | Store and search chunk embeddings. Use compatible embedding models for indexing and queries.                                                                                                                       |
| Keyword and identifier retrieval | Support exact document identifiers, provision references, and legal terminology alongside semantic queries. Combine and deduplicate candidates from the same corpus.                                               |
| Legal relationship graph         | Represent document/provision relationships including amendments, supplements, replacement, repeal, and cross-references, with affected scope, dates, and supporting sources.                                       |
| Version and applicability checks | Distinguish current, historical, not-yet-effective, partially affected, and unknown status where the data supports it. Consider relevant dates and transitional provisions; do not always select the newest text.  |
| Grounded answers and citations   | Link material legal claims to supporting passages and the correct document version. Separate quoted law, explanation, assumptions, and unresolved questions.                                                       |
| Evidence-aware fallback          | Report insufficient evidence, missing coverage, conflicting sources, or unknown status. Do not invent provisions, sources, or a definitive legal outcome.                                                          |
| Source inspection                | Open the cited passage with its document identity, provision location, source, and available version/status information.                                                                                           |
| Corpus administration            | Import and validate data, inspect failures, index/reindex, and publish an identifiable corpus version. Keep previously cited versions traceable.                                                                   |
| Scheduled corpus updates         | Run a repeatable update script daily or weekly, detect new/changed official documents, and stage them for validation and administrator approval before publication.                                                |
| User document proposals          | Let users propose missing authority-issued documents with source evidence, track review status, and receive approval/rejection reasons. Proposals are excluded from public retrieval until approved and published. |
| Access and operating limits      | Separate visitor and administrator privileges. Visitors cannot modify the shared corpus, configure providers, or run terminal/device tools. Bound requests, agent steps, and model spending.                       |
| Evaluation and diagnostics       | Maintain a reviewed legal question set and record retrieval results, selected evidence, model/corpus versions, errors, latency, and token/cost usage when available.                                               |

Legal relationships extracted by a model are candidates until validated. Vector
similarity and graph connectivity alone do not establish legal validity. Unknown
or incomplete status must remain visible in retrieval and answers.

The answer should provide a plain-language explanation first, followed by the
legal basis and relevant qualifications. Detailed evidence remains accessible to
expert readers without requiring a separate reasoning engine.

## 4. Features to add after the core journey works

### Should have

- Explicit plain-language and detailed answer views.
- Side-by-side comparison of provision versions, highlighting changed passages.
- A timeline of document changes and their supporting sources.
- Feedback categories for wrong sources, wrong versions, unsupported claims, and
  unclear explanations.
- Search filters for document type, identifier, subject, date, and status.
- Saved conversations and exportable answers that retain citations and corpus
  version information.
- A reviewer interface for validating extracted legal relationships and corrections.

### Wishlist

- An interactive legal knowledge graph.
- Notifications when a tracked provision changes.
- Analysis of user-uploaded case materials with separate access and retention rules.
- Multiple specialist agents where evaluation demonstrates a benefit.
- Additional legal domains, judgments, or case law after separate corpus approval.

## 5. Treatment of existing platform features

| Decision                          | Feature groups                                                                                                                                                    |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keep and adapt                    | Chat, model runtime, agent tool execution, knowledge bases, file parsing, embeddings, retrieval, document reading, necessary background jobs, and access control. |
| Keep for administrators           | Corpus editing/import, provider settings, evaluation, diagnostics, and operating limits.                                                                          |
| Hide from the first demo          | General project management, group chat, full Goals/Tasks interfaces, agent mail, personal memory, self-learning, dashboards, artboards, and general automation.   |
| Candidates for later code removal | Media generation, coding agents, terminal/device execution, cloud development environments, marketplace, and integrations without a selected Legal AI use case.   |

Hiding a feature does not authorize removing its shared services or existing data.
For example, parsing and embedding still require background processing even if
the public Tasks interface is removed. Existing user-data deletion or schema
removal needs an explicit migration and recovery decision.

## 6. Technical starting point

- Reuse PostgreSQL and pgvector rather than introducing another vector database
  for the first demo. The current embedding schema uses 1,024 dimensions; verify
  compatibility before importing existing vectors or selecting an embedding model.
- Build on the existing retrieval and agent runtime. Current vector search over
  uploaded-file chunks and keyword search over inline documents need adaptation
  into a consistent legal-corpus retrieval pipeline.
- A legal graph can initially use relational tables and explicit edges in
  PostgreSQL. A separate graph database is optional, not a first-demo requirement.
- Evaluate reranking against the legal question set before making it a mandatory
  component. A configuration field is not evidence of a working reranking pipeline.
- Keep the legal corpus and validated relationship graph separate from personal
  memory, agent self-learning, and the existing task/goal graph.

## 7. Completion criteria

The first demo is ready when:

1. A declared corpus version can be imported, validated, indexed, and searched.
2. Demonstration questions retrieve relevant provisions and produce supported
   answers with citations that open the correct source passages.
3. The reviewed test set covers semantic questions, exact provision lookup,
   amendments, historical dates, partial changes, insufficient evidence, and
   out-of-scope questions.
4. Unknown status and missing material facts produce an explicit limitation or
   follow-up question rather than an unsupported conclusion.
5. Visitors can complete the Q\&A and document-lookup journeys without exposure to
   unrelated platform interfaces or privileged tools.
6. Administrators can inspect retrieval/evaluation failures and trace an answer
   to its corpus, model, and supporting evidence.
7. The update script can run repeatedly without duplicate publication, and a
   failed update leaves the last published corpus usable.
8. User proposals and scheduled discoveries pass through administrator review;
   pending/rejected content cannot appear in public search, citations, or tool reads.
9. A changed document creates a traceable revision; historical citations remain
   resolvable after publication of an update.
10. Critical correctness, data-loss, and access-control failures on the retained
    paths are resolved. Quality thresholds are agreed after the dataset and a
    baseline evaluation are available.

Evaluation must distinguish retrieval relevance, citation support, version/status
correctness, answer grounding, and the ability to withhold unsupported conclusions.
A successful model response or a high similarity score is not sufficient.

## 8. Implementation order and remaining decisions

1. Confirm dataset coverage, source provenance, and the demo environment.
2. Establish a working baseline for chat, import, retrieval, and source viewing;
   fix critical failures in these paths.
3. Hide unrelated surfaces, then remove selected modules after checking their
   callers, shared services, tests, and data dependencies.
4. Implement legal structure, versioned relationships, and grounded Q\&A.
5. Evaluate against reviewed questions and complete the declared demo journeys.
6. Add should-have features only after the core quality criteria are met.

Before data integration, decide the exact criminal-law corpus boundaries,
authoritative source endpoints, the daily or weekly update cadence, who validates
legal relationships and reference answers, whether Q\&A visitors need accounts,
how proposal submitters are identified, and the model/deployment budget.
Historical versions are retained; the exact applicability rules still require
reviewed legal requirements.

Repository-wide lint cleanup, splitting oversized tests, and migrating every
legacy store are separate maintenance work. They do not block scope reduction
unless a specific issue affects a retained demo path.

## 9. Shared corpus and data lifecycle

### Source preservation and normalization

Keep these layers separate:

| Layer                             | Purpose                                                                                                                                                                                      |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source snapshot                   | Preserve the imported JSON and, when obtainable, the original official file/HTML with its source URL, retrieval time, and content checksum. Never overwrite an earlier snapshot.             |
| Canonical document text           | Store a complete, normalized, versioned text with document metadata and traceability to its source. Distinguish the enacted text from later amendments or a reconstructed consolidated view. |
| Legal structure and relationships | Represent document sections, articles, clauses, points, parent links, provision identifiers, versions, and source-supported amendment/repeal relationships.                                  |
| Retrieval chunks and embeddings   | Derive searchable passages from a canonical document revision. Record the chunking policy and embedding model revision so the index can be rebuilt.                                          |

Legal structure is preserved independently of vector chunking. For indexing, start
with coherent provisions and include their heading and parent context. Group very
short units when useful and split unusually long provisions without losing the
source location. Do not require every vector passage to be the smallest legal unit.
Keyword search and the legal graph also derive from approved canonical data; they
must not depend on the vector index being the only copy of the text.

The inspected import contains 306 document records and 30,647 existing chunk records:
1,534 article, 15,371 clause, 13,728 point, and 14 document nodes. No document-level
`text`, `full_text`, `content`, `original_text`, or `raw_text` field was present.
There are 742 `validity_history` records across 301 documents;
18 documents have `provision_versions`, and 2,388 chunks carry `versions`.
These are dataset observations, not independently verified legal facts.

Preserve these existing identifiers, histories, and version annotations during
migration. Do not flatten them away or treat duplicated version annotations at
different levels as independent legal changes without reconciliation. Some sampled
text has merged words and chapter headings inside leaf passages; seven documents
carry a `content_status` field. Recover and validate complete official text where
available. A concatenation of leaf chunks is a reconstruction, not proof that the
original document, parent wording, tables, attachments, or ordering was preserved.
Unresolved extraction problems block publication of the affected text.

### Updates and administrator review

Use a daily or weekly externally scheduled script; cadence is deployment
configuration, not a separate user-facing automation feature. Each run:

1. Checks configured official sources for new documents and changed content or metadata.
2. Preserves a source snapshot and detects duplicates using source identifiers and checksums.
3. Stages candidate changes, validates metadata/text, and reports failures for review.
4. Presents the source, issuing authority, changed passages, and proposed relationships to an administrator.
5. After approval, builds the required text/graph/search artifacts and publishes a consistent corpus revision.

Approval and publication are separate states. Failed indexing does not make a
partially prepared revision publicly available. Unchanged text does not need new
embeddings merely because status metadata changed, but status/relationship changes
must still appear consistently in the published revision. Track run results,
errors, and last successful source checks. Failed or unavailable checks are not
reported as confirmation that the corpus is up to date.

For the first demo, both user proposals and script-discovered additions or changes
require administrator approval. This can later be relaxed for explicitly trusted
update classes after validation is demonstrated.

### User document proposals

Accept a document identifier/title, an official source link, and the reason it is
missing or outdated; allow an attached copy when needed for review. Eligible
material must have been issued by the state or a competent authority. An official
host or a user's description alone does not establish that the issuer had the
necessary authority; the administrator verifies provenance and eligibility.

Use the review path:

```text
Submitted → Under review → Approved → Prepared and published
                       → Rejected with a reason
                       → Needs additional evidence → Under review
```

Link duplicate proposals to an existing document or review item. Preserve the
submitter, evidence, reviewer, decision time, and reason. Revisions after approval
require a new review. Keep review material outside public search and agent context;
checking publication state must happen on the backend for search and direct reads.

Editorial approval, publication status, and legal effect status are separate facts.
An approved historical document may be expired, and an approved future document may
not yet be effective. Neither is silently treated as current law.

### Expansion across legal domains

Start with one shared legal corpus and one compatible embedding index family.
Use multi-valued domain/subdomain labels and relationships rather than copying the
same document into a separate collection for every legal field. A document may
belong to criminal law, criminal procedure, and other domains simultaneously.

Apply the active domain, publication, and relevant version filters as part of
retrieval. Avoid selecting a global top-k and only then discarding out-of-domain
results. Support explicit cross-domain retrieval when scope is expanded, and mark
unsupported domains clearly while the demo remains criminal-law focused. Test
filtered retrieval recall when approximate indexes are introduced or tuned.

Different fields alone do not require separate vector spaces. Separate embedding
indexes when the model/revision or preprocessing produces incompatible embeddings,
even if vector dimensions match. Build and evaluate a replacement index before
switching readers during an embedding-model migration. Physical partitions or
separate stores are later options for measured scale, independent operations, or
different access boundaries. Future private user documents remain separate from
the published shared corpus regardless of the physical database layout.

## 10. First implementation stage (2026-12-05)

The legal research experience is the permanent Evidentia product default. It does
not depend on `FEATURE_FLAGS` or runtime overrides. The former `legal_demo` flag
has been removed; existing deployment values no longer select a product profile.
No database migration or stored-data rewrite is required.

Implemented in this stage:

- Home uses the existing inbox chat agent, ignoring a saved alternate home-agent
  selection. Conversation and user/workspace isolation remain in place.
- Navigation, home modes, customization, agent management, groups, tasks,
  projects, media generation, marketplace, memory, and configuration entrypoints
  outside the demo are hidden or redirected. Selected core settings and the
  existing library remain accessible.
- Account onboarding retains privacy, language, and name setup without the
  interests, connector configuration, or marketplace-agent selection steps.
- Tool discovery and execution permit only the existing read-only knowledge-base
  tools. Shell, MCP, sub-agent, and knowledge mutation tools are rejected even
  when referenced by an old tool payload.
- Deployment configuration must load before route surfaces render; failure
  presents a retry action.

This stage does not delete stored agents, conversations, documents, database
schema, shared workers, or the underlying multi-agent implementation. It does not
replace the existing library with the published shared legal corpus. Direct
non-tool APIs and alternative agent runtimes have not been comprehensively retired.
These are follow-up implementation tasks, together with the canonical document
model, reviewed ingestion, version/graph-aware retrieval, and legal-answer
validation described above. The imported JSON has not been modified or ingested.

The new Home placeholder has English and Simplified Chinese locale entries;
other locale translations, including Vietnamese, currently use the English
fallback until a dedicated translation pass.

### Unified chat surface (2026-12-06)

Evidentia now uses the conversation workspace directly at `/` (or the active
workspace root). `/?topic=<id>` identifies an existing conversation, and `/`
starts a new one. The main sidebar contains the existing conversation list,
including its rename, archive, search, and additional-history behavior. There is
no separate home composer or agent sidebar in this journey.

Old inbox-agent chat links redirect to the root while retaining their topic and
thread. Links for other stored agents return to the root without moving their
conversation or pending message into the inbox agent. Stored data is unchanged.
The former platform-profile route branch has been removed.

### Lightweight chat projects

Evidentia supports optional projects as conversation containers at the root
URL (`/?project=<id>` and `/?project=<id>&topic=<id>`). The existing project and
topic models persist membership; creating a demo project uses the inbox Legal
Agent rather than creating another agent. Advanced project routes stay disabled.

Project conversations appear under their own project in the sidebar and are
excluded from standalone Chat/Pinned sections and the standalone history drawer.
A topic's stored project determines its canonical URL; changing the project query
does not move it. The demo offers no move-to-project or cross-project reassignment
action. Existing standalone topics are not migrated automatically.

The Project heading includes a compact create button; Chat, Pinned, and Project
headings can each collapse and expand their own contents. Projects have no pin
action or pin-based ordering. Within a project, pinned conversations sort first
and receive a semantic accent color without a separate pinned-chat heading.
Standalone chat pins retain their existing Pinned section.

Opening a project displays the same welcome and composer as the root chat. It
stages the project as the pending conversation's membership and creates the topic
on the first message, rather than requiring a separate start-topic action.
Leaving the draft clears its staging so the next standalone chat stays outside
the project.
