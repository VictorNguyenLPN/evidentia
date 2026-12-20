import type { LegalDocumentBody } from '@lobechat/types';
import { sql } from 'drizzle-orm';
import { customType, index, integer, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

import { timestamps } from './_helpers';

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
