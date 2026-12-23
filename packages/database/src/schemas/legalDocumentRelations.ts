import { sql } from 'drizzle-orm';
import { pgMaterializedView, text } from 'drizzle-orm/pg-core';

import { canonicalLegalSource } from '../utils/legalDocumentSource';

// Metadata supplies the edge. A published source passage is required to cite it.
export const legalDocumentRelations = pgMaterializedView('legal_document_relations', {
  effectiveFrom: text('effective_from').notNull(),
  eventKey: text('event_key').notNull(),
  relationLabel: text('relation_label').notNull(),
  sourceChunkId: text('source_chunk_id').notNull(),
  sourceDocumentId: text('source_document_id').notNull(),
  targetDocumentId: text('target_document_id').notNull(),
  targetProvisionId: text('target_provision_id').notNull(),
  targetProvisionTitle: text('target_provision_title').notNull(),
}).as(sql`
  WITH documents AS MATERIALIZED (
    SELECT id, title, ${canonicalLegalSource(sql`source_url`, sql`id`)} AS source_key
    FROM legal_documents
  ), events AS (
    SELECT DISTINCT ON (law.id, version->>'eventKey')
      law.id AS target_document_id, version->>'eventKey' AS event_key,
      version#>>'{sourcePayload,source_doc_id}' AS source_id,
      version#>>'{sourcePayload,source_doc_title}' AS source_title,
      version#>>'{sourcePayload,source_provision_id}' AS source_provision_id,
      version#>>'{sourcePayload,provision_id}' AS target_provision_id,
      version#>>'{sourcePayload,provision_title}' AS target_provision_title,
      version#>>'{sourcePayload,relation_label}' AS relation_label,
      version#>>'{sourcePayload,eff_from}' AS effective_from
    FROM legal_documents law
    CROSS JOIN LATERAL jsonb_path_query(law.metadata, '$.legal.provisionVersions[*]') AS version
    WHERE nullif(trim(version->>'eventKey'), '') IS NOT NULL
    ORDER BY law.id, version->>'eventKey', version
  )
  SELECT event.effective_from, event.event_key, event.relation_label,
    passage.id AS source_chunk_id, source.id AS source_document_id,
    event.target_document_id, event.target_provision_id, event.target_provision_title
  FROM events event
  CROSS JOIN LATERAL (
    SELECT id, count(*) OVER (PARTITION BY priority) AS candidate_count
    FROM (
      SELECT id, CASE WHEN id = event.source_id OR source_key = 'vbpl:' || event.source_id
        THEN 0 ELSE 1 END AS priority
      FROM documents
      WHERE id = event.source_id OR source_key = 'vbpl:' || event.source_id OR title = event.source_title
    ) candidates
    ORDER BY priority, id LIMIT 1
  ) source
  CROSS JOIN LATERAL (
    SELECT chunk.id
    FROM legal_document_chunks chunk
    WHERE chunk.document_id = source.id
      AND chunk.metadata->>'publicLawIndexPending' IS DISTINCT FROM 'true'
      AND trim(chunk.text) <> ''
      AND (chunk.metadata#>>'{legal,provisionId}' = event.source_provision_id
        OR (chunk.metadata#>'{legal,provisionIds}') ? event.source_provision_id)
    ORDER BY chunk.index, chunk.id LIMIT 1
  ) passage
  WHERE source.candidate_count = 1 AND source.id <> event.target_document_id
    AND event.relation_label IN ('Sửa đổi', 'Bổ sung', 'Sửa đổi, bổ sung', 'Thay thế', 'Bãi bỏ')
    AND event.effective_from ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    AND pg_input_is_valid(event.effective_from, 'date')
    AND nullif(trim(event.source_provision_id), '') IS NOT NULL
    AND nullif(trim(event.target_provision_id), '') IS NOT NULL
    AND nullif(trim(event.target_provision_title), '') IS NOT NULL
`);
