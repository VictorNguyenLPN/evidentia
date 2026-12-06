# Evidentia product scope

Evidentia is a Vietnamese legal research website for general and legally trained
readers. The first demo covers criminal law; criminal procedure and historical
coverage require explicit corpus approval.

## Feature checklist

Checked items describe the implemented interface. Unchecked items are demo targets,
not claims of completion.

| Done | Feature                 | Short description                                                           |
| ---- | ----------------------- | --------------------------------------------------------------------------- |
| ☑    | Chat workspace          | One conversation interface with history, search, rename, archive, and pins. |
| ☑    | Chat projects           | Optional containers for related conversations.                              |
| ☐    | Legal Q\&A              | Answer Vietnamese questions and clarify missing facts or dates.             |
| ☐    | Shared legal corpus     | Store approved documents, sources, legal structure, and versions.           |
| ☐    | Hybrid retrieval        | Combine semantic search with exact identifiers and legal terms.             |
| ☐    | Legal relationships     | Track amendments, supplements, replacement, repeal, and references.         |
| ☐    | Applicability checks    | Select provisions using relevant dates, status, and transitional rules.     |
| ☐    | Cited answers           | Link legal claims to supporting passages and document versions.             |
| ☐    | Evidence limits         | Explain missing, conflicting, unknown, or out-of-scope evidence.            |
| ☐    | Document lookup         | Read provisions, metadata, versions, and cited passages.                    |
| ☐    | Coverage information    | Show covered topics, corpus revision, update date, and known gaps.          |
| ☐    | Corpus administration   | Import, validate, index, review, and publish corpus revisions.              |
| ☐    | Scheduled updates       | Detect official-source changes daily or weekly for review.                  |
| ☐    | Document proposals      | Let users submit missing documents and track review decisions.              |
| ☐    | Access and usage limits | Separate visitor/admin permissions and bound requests and model spending.   |
| ☐    | Evaluation              | Measure retrieval, citations, applicability, answer quality, and failures.  |

## Feature details

### Chat workspace and projects

- The root route opens the shared Legal Agent conversation workspace.
- History supports search, rename, archive, and pins.
- Optional projects group conversations using the existing topic/project models; a project's first message creates its conversation.
- Existing conversations are not moved automatically.
- Legacy inbox links redirect to the root while preserving their topic and thread.

### Legal Q\&A

- Use one centrally configured Legal Agent with bounded retrieval and verification tools.
- Keep each conversation's context, execution state, and authorization separate.
- Ask for missing material facts or dates, retrieve evidence, check applicability, and answer in plain language with legal references and unresolved points.

### Shared legal corpus

- Published legal documents are shared across the system.

- Keep source snapshots, complete normalized document revisions, legal structure, and retrieval chunks traceable to one another.

- Preserve identifiers, source URLs, import dates, checksums, version history, and article/clause/point locations.

- Chunk coherent provisions with headings and parent context; split long passages without losing source locations.

- Chunks and embeddings are rebuildable indexes, not the only copy of the legal text.

- Private user materials remain separate.

- The initial `CentralCriminalLaws.json` contains 306 documents and 30,647 chunk records, but no complete document-text field was found.

- Preserve its identifiers and version annotations, reconcile duplicates, and recover official text where available.

- Unresolved extraction errors block publication of affected text.

- Dataset inclusion alone does not establish coverage approval or legal validity.

### Retrieval, relationships, and applicability

- Combine semantic search with keyword, document-identifier, and provision lookup; deduplicate results from the same corpus.

- Apply publication, domain, and version filters during retrieval.

- Domain labels may overlap without duplicating documents.

- Record relationships with affected provisions, dates, and supporting sources.

- Model-extracted relationships require validation.

- Distinguish current, historical, future, partially affected, and unknown status.

- Consider transitional provisions; the newest text is not always applicable.

- Similarity and graph links do not prove legal validity.

### Answers and source inspection

- Explain the answer first, then show its legal basis and qualifications.

- Separate quoted law, explanation, assumptions, and unresolved questions.

- Citations must open the supporting passage with its document identity, provision, source, and version.

- Report missing coverage, conflicting sources, or unknown status.

- Ask follow-up questions or withhold unsupported conclusions.

- Show corpus scope, revision, update date, and known limits alongside the research experience.

### Administration, updates, and proposals

- Administrators import, validate, review, index, and publish identifiable corpus revisions.

- Preserve historical citations.

- Failed indexing or updates leave the previous published revision usable; approval alone does not publish a revision.

- A daily or weekly external script checks configured official sources, preserves snapshots, detects duplicates, and stages changes for administrator approval.

- Record failures and the last successful check; failed checks do not establish that the corpus is current.

- Metadata-only changes need no new embeddings when text is unchanged, but must appear consistently after publication.

- Users propose a document identifier/title, official source link, and reason; attachments may support review.

- Administrators verify issuing authority and source eligibility.

- Track submitter, evidence, reviewer, decision time, and reason; link duplicates to existing review items.

- Changes after approval require another review.

```text
Submitted → Under review → Approved → Prepared and published
                       → Rejected with a reason
                       → Needs additional evidence → Under review
```

- Pending and rejected material stays outside public search, citations, direct reads, and agent context through backend checks.
- Editorial approval, publication, and legal effect are separate states.

### Access, limits, and evaluation

- Visitors cannot edit the shared corpus, configure providers, or run terminal/device tools.

- Bound requests, agent steps, and model spending.

- Administrators inspect retrieval results, selected evidence, model/corpus versions, errors, latency, and available token/cost usage.

- Use reviewed questions covering semantic search, exact provisions, amendments, historical dates, partial changes, insufficient evidence, and out-of-scope queries.

- Evaluate retrieval relevance, citation support, version/status correctness, answer grounding, and appropriate refusal to conclude.

- Set quality thresholds after establishing a reviewed dataset and baseline.

## After the core demo

- **Next:** plain/detailed answer views, version comparison, change timelines,
  source/version feedback, search filters, saved/exported cited answers, and a
  relationship-review interface.
- **Later:** interactive graph, provision-change alerts, private case materials,
  specialist agents, and additional domains or case law after separate approval.

## Implementation boundaries

- Reuse PostgreSQL, pgvector, file parsing, background jobs, and the agent runtime.
- Adapt existing file-vector and inline-document keyword retrieval to the shared legal corpus.
- Verify model compatibility with the current 1,024-dimension schema.
- Start legal relationships in PostgreSQL.
- Add a graph database or mandatory reranking only when evaluation justifies it.
- Replace incompatible embedding indexes through a validated migration, even when dimensions match.
- Legal research is the product default; the former `legal_demo` flag is removed.
- The current interface hides unrelated platform surfaces and limits agent tools to read-only knowledge-base tools.
- Basic settings and the existing library remain.
- The published legal corpus, reviewed ingestion, version/graph-aware retrieval, and answer validation remain targets.
- The source JSON has not been ingested.
- Direct non-tool APIs and alternative runtimes still need an access review.
- Keep unrelated project management, group agents, memory, media generation, coding/device tools, marketplace, and general automation outside the demo.
- Hiding interfaces does not authorize deleting shared services or stored data.

## Demo completion

- Import, validate, index, and search a declared corpus revision.
- Complete Q\&A and document lookup with citations opening the correct passages.
- Pass reviewed cases for versions, amendments, unknown status, and missing facts.
- Keep privileged tools and unpublished material inaccessible to visitors.
- Trace answers to their evidence, corpus revision, and model.
- Repeat updates without duplicate publication; retain historical citations and
  a usable published corpus after failures.
- Resolve critical correctness, access-control, and data-loss failures on demo paths.

## Before ingestion

- Confirm corpus boundaries and official sources.
- Choose the update cadence and reviewers.
- Define visitor account requirements and proposal identity.
- Review applicability rules and deployment/model budget.
- Implement corpus and retrieval foundations before adding optional features.
