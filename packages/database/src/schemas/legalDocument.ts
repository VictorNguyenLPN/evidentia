import type { LegalDocumentBody } from '@lobechat/types';
import { index, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core';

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
