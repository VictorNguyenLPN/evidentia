import { sql } from 'drizzle-orm';

import type { LobeChatDatabase } from '../types';
import { isPublishedLegalChunk } from './legalDocumentIndex';
import type { LegalDocumentSearchHit } from './legalDocumentVectorSearch';

export type LegalAmendmentSeed = { documentId: string } & (
  { articlePath: string[]; chunkId?: never } | { articlePath?: never; chunkId: string }
);

type LegalAmendmentHit = Omit<LegalDocumentSearchHit, 'score'> & {
  effectiveFrom: string;
  relationLabel: string;
  sourceUrl: string;
  targetDocumentId: string;
  targetIdentity: string;
  targetProvisionTitle: string;
};

export const findLegalDocumentAmendments = async (
  db: LobeChatDatabase,
  seeds: LegalAmendmentSeed[],
) => {
  if (!seeds.length) return [];

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('statement_timeout', '3000', true)`);
    // Materialize the retrieved scope so PostgreSQL reads its chunks once for all matching edges.
    const { rows } = await tx.execute<LegalAmendmentHit>(sql`
      WITH requested AS (
        SELECT seed->>'chunkId' AS chunk_id, seed->>'documentId' AS document_id,
          seed->'articlePath' AS article_path, rank
        FROM jsonb_array_elements(${JSON.stringify(seeds)}::jsonb) WITH ORDINALITY AS input(seed, rank)
      ), scopes AS MATERIALIZED (
        SELECT chunk.document_id, chunk.metadata, requested.rank
        FROM requested JOIN legal_document_chunks chunk ON chunk.id = requested.chunk_id
          AND chunk.document_id = requested.document_id
        WHERE ${isPublishedLegalChunk(sql`chunk.metadata`)}
        UNION ALL
        SELECT chunk.document_id, chunk.metadata, requested.rank
        FROM requested JOIN legal_document_chunks chunk ON chunk.document_id = requested.document_id
        WHERE ${isPublishedLegalChunk(sql`chunk.metadata`)} AND requested.article_path IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(requested.article_path)
              WITH ORDINALITY AS heading(value, position)
            WHERE trim(regexp_replace(heading.value, '[[:space:]]+', ' ', 'g')) IS DISTINCT FROM
              trim(regexp_replace((chunk.metadata#>'{legal,hierarchyPath}')->>heading.position::int,
                '[[:space:]]+', ' ', 'g'))
          )
      ), matches AS MATERIALIZED (
        SELECT edge.target_document_id, edge.event_key, min(scopes.rank) AS rank
        FROM scopes JOIN legal_document_relations edge ON edge.target_document_id = scopes.document_id
        WHERE scopes.metadata#>>'{legal,nodeType}' = 'document'
          OR scopes.metadata#>>'{legal,provisionId}' = edge.target_provision_id
          OR (scopes.metadata#>'{legal,provisionIds}') ? edge.target_provision_id
          OR EXISTS (
            SELECT 1 FROM jsonb_path_query(scopes.metadata, '$.legal.versionRefs[*]') AS ref
            WHERE ref->>'eventKey' = edge.event_key
              AND coalesce(ref->>'targetProvisionId', edge.target_provision_id) = edge.target_provision_id
          )
        GROUP BY edge.target_document_id, edge.event_key
      )
      SELECT chunk.id AS "chunkId", source.id AS "documentId", source.identity, source.title,
        source.updated_at AS "documentUpdatedAt", source.effect_date AS "effectDate",
        source.effect_status AS "effectStatus", source.source_url AS "sourceUrl",
        chunk.metadata#>'{legal,hierarchyPath}' AS "hierarchyPath", left(chunk.text, 1100) AS excerpt,
        edge.effective_from AS "effectiveFrom", edge.relation_label AS "relationLabel",
        target.id AS "targetDocumentId", target.identity AS "targetIdentity",
        edge.target_provision_title AS "targetProvisionTitle"
      FROM matches JOIN legal_document_relations edge USING (target_document_id, event_key)
      JOIN legal_documents target ON target.id = edge.target_document_id
      JOIN legal_documents source ON source.id = edge.source_document_id
      JOIN legal_document_chunks chunk ON chunk.id = edge.source_chunk_id AND chunk.document_id = source.id
      WHERE ${isPublishedLegalChunk(sql`chunk.metadata`)}
      ORDER BY matches.rank, edge.effective_from DESC, edge.target_document_id, edge.event_key
      LIMIT 12
    `);
    return rows;
  });
};
