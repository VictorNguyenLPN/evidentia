import type {
  LegalDocumentBody,
  LegalDocumentImportAction,
  LegalDocumentImportBatchStatus,
  LegalDocumentImportSourceKind,
  LegalImportBatchSummary,
  LegalImportCrawlerError,
  LegalImportIssue,
  NormalizedLegalDocumentPayload,
} from '@lobechat/types';
import { sql } from 'drizzle-orm';
import {
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { timestamps, timestamptz } from './_helpers';

/** Curated deployment-wide corpus. Ordinary user libraries retain their existing ownership. */
export const legalDocuments = pgTable('legal_documents', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  identity: text('identity').notNull(),
  issueDate: text('issue_date'),
  effectDate: text('effect_date'),
  effectStatus: text('effect_status'),
  sourceUrl: text('source_url').notNull(),
  sourceSha256: text('source_sha256').notNull(),
  body: jsonb('body').$type<LegalDocumentBody>().notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull(),
  warningCount: integer('warning_count').notNull(),
  ...timestamps,
});

/** Publication updates this marker in the same transaction as visible chunks and vectors. */
export const legalDocumentIndexState = pgTable('legal_document_index_state', {
  id: text('id').primaryKey(),
  revision: integer('revision').notNull(),
});

/** Source units for backend retrieval only; never included in the public reading API. */
export const legalDocumentChunks = pgTable(
  'legal_document_chunks',
  {
    id: text('id').primaryKey(),
    documentId: text('document_id')
      .references(() => legalDocuments.id, { onDelete: 'cascade' })
      .notNull(),
    index: integer('index').notNull(),
    text: text('text').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull(),
  },
  (table) => [index('legal_document_chunks_document_id_idx').on(table.documentId)],
);

const denseVector = customType<{ data: number[]; driverData: string }>({
  dataType: () => 'vector',
  fromDriver: (value) => value.slice(1, -1).split(',').map(Number),
  toDriver: (value) => JSON.stringify(value),
});

export const legalDocumentEmbeddings = pgTable(
  'legal_document_embeddings',
  {
    chunkId: text('chunk_id')
      .references(() => legalDocumentChunks.id, { onDelete: 'cascade' })
      .notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    embedding: denseVector('embedding').notNull(),
    dimensions: integer('dimensions')
      .generatedAlwaysAs(sql`vector_dims(embedding)`)
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.chunkId, table.provider, table.model, table.dimensions] }),
  ],
);

/** Staging batches for crawler or JSON imports before explicit corpus publication. */
export const legalDocumentImportBatches = pgTable(
  'legal_document_import_batches',
  {
    actorId: text('actor_id').notNull(),
    appliedAt: timestamptz('applied_at'),
    crawlerErrors: jsonb('crawler_errors').$type<LegalImportCrawlerError[]>().notNull().default([]),
    errorMessage: text('error_message'),
    id: text('id').primaryKey(),
    payloadSha256: text('payload_sha256').notNull(),
    sourceKind: text('source_kind').$type<LegalDocumentImportSourceKind>().notNull(),
    sourceRef: text('source_ref'),
    status: text('status').$type<LegalDocumentImportBatchStatus>().notNull().default('staged'),
    summary: jsonb('summary').$type<LegalImportBatchSummary>().notNull(),
    ...timestamps,
  },
  (table) => [
    index('legal_doc_import_batches_status_created_idx').on(table.status, table.createdAt),
    uniqueIndex('legal_doc_import_batches_open_payload_idx')
      .on(table.payloadSha256)
      .where(sql`${table.status} = 'staged'`),
  ],
);

/** Per-document preview and normalized payload staged under a single import batch. */
export const legalDocumentImportCandidates = pgTable(
  'legal_document_import_candidates',
  {
    action: text('action').$type<LegalDocumentImportAction>().notNull(),
    batchId: text('batch_id')
      .references(() => legalDocumentImportBatches.id, { onDelete: 'cascade' })
      .notNull(),
    changedFields: jsonb('changed_fields').$type<string[]>().notNull().default([]),
    errors: jsonb('errors').$type<LegalImportIssue[]>().notNull().default([]),
    expectedPreviousSha256: text('expected_previous_sha256'),
    id: text('id').primaryKey(),
    identity: text('identity').notNull().default(''),
    normalizedDocument: jsonb('normalized_document').$type<NormalizedLegalDocumentPayload | null>(),
    position: integer('position').notNull(),
    semanticSha256: text('semantic_sha256'),
    sourceKey: text('source_key'),
    sourceUrl: text('source_url'),
    targetDocumentId: text('target_document_id'),
    title: text('title').notNull().default(''),
    warnings: jsonb('warnings').$type<LegalImportIssue[]>().notNull().default([]),
    ...timestamps,
  },
  (table) => [
    index('legal_doc_import_candidates_batch_pos_idx').on(table.batchId, table.position),
    index('legal_doc_import_candidates_target_idx').on(table.targetDocumentId),
  ],
);
