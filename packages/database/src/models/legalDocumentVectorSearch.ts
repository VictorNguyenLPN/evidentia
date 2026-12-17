import type { FilesConfigItem } from '@lobechat/types';
import { sql } from 'drizzle-orm';

import type { LobeChatDatabase } from '../types';

interface LegalDocumentSearchHit {
  chunkId: string;
  documentId: string;
  documentUpdatedAt: Date | string;
  effectDate: string | null;
  effectStatus: string | null;
  excerpt: string;
  hierarchyPath: unknown;
  identity: string;
  score: number;
  title: string;
}

export const findLegalDocumentArticleChunks = async (
  db: LobeChatDatabase,
  { article, clause, identity }: { article: string; clause?: string; identity: string },
  excerptLength: number,
) => {
  const articlePattern = `^Điều[[:space:]]+${article}([[:space:].:–—-]|$)`;
  const hierarchy = sql`CASE
    WHEN jsonb_typeof(chunk.metadata #> '{legal,hierarchyPath}') = 'array'
    THEN chunk.metadata #> '{legal,hierarchyPath}'
    ELSE '[]'::jsonb END`;
  const clauseFilter = clause
    ? sql`AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(${hierarchy}) AS heading
        WHERE heading ~* ${`^Khoản[[:space:]]+${clause}([[:space:].:–—-]|$)`})`
    : sql.empty();
  const query = sql`
    WITH matching AS MATERIALIZED (
      SELECT chunk.id, chunk.metadata AS "chunkMeta", law.metadata AS "lawMeta"
      FROM legal_documents law
      JOIN legal_document_chunks chunk ON chunk.document_id = law.id
      WHERE upper(law.identity) = upper(${identity})
        AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(${hierarchy}) AS heading
          WHERE heading ~* ${articlePattern})
        ${clauseFilter}
      ORDER BY law.id, chunk.index
      LIMIT 5
    ), amendment_refs AS MATERIALIZED (
      SELECT DISTINCT version #>> '{sourcePayload,source_doc_title}' AS title,
        version #>> '{sourcePayload,source_provision_id}' AS "provisionId"
      FROM matching
      CROSS JOIN LATERAL jsonb_path_query("chunkMeta", '$.legal.versionRefs[*]') AS ref
      JOIN LATERAL jsonb_path_query("lawMeta", '$.legal.provisionVersions[*]') AS version
        ON version->>'eventKey' = ref->>'eventKey'
    ), amendments AS (
      SELECT DISTINCT replacement.id
      FROM amendment_refs
      JOIN legal_documents amending_law
        ON amending_law.title = amendment_refs.title
      CROSS JOIN LATERAL (
        SELECT id FROM legal_document_chunks
        WHERE document_id = amending_law.id
          AND metadata #>> '{legal,provisionId}' = amendment_refs."provisionId"
        ORDER BY index
        LIMIT 5
      ) AS replacement
      ORDER BY replacement.id
      LIMIT 5
    ), sources AS (
      SELECT id, 0 AS priority FROM amendments
      UNION ALL
      SELECT id, 1 AS priority FROM matching
    )
    SELECT chunk.id AS "chunkId", law.id AS "documentId", law.identity, law.title,
      law.updated_at AS "documentUpdatedAt",
      law.effect_date AS "effectDate", law.effect_status AS "effectStatus",
      chunk.metadata #> '{legal,hierarchyPath}' AS "hierarchyPath",
      left(chunk.text, ${excerptLength}) AS excerpt, 1::float AS score
    FROM sources
    JOIN legal_document_chunks chunk ON chunk.id = sources.id
    JOIN legal_documents law ON law.id = chunk.document_id
    ORDER BY sources.priority, law.id, chunk.index
  `;
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('statement_timeout', '5000', true)`);
    const { rows } = await tx.execute<LegalDocumentSearchHit & Record<string, unknown>>(query);
    return rows;
  });
};

export const searchLegalDocumentVectors = async (
  db: LobeChatDatabase,
  { model, provider }: FilesConfigItem,
  vector: number[],
  excerptLength: number,
) =>
  db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('statement_timeout', '5000', true)`);
    const { rows } = await tx.execute<LegalDocumentSearchHit & Record<string, unknown>>(sql`
      WITH compatible_vectors AS MATERIALIZED (
        SELECT chunk_id, embedding FROM legal_document_embeddings
        WHERE provider = ${provider} AND model = ${model} AND dimensions = ${vector.length}
      ), nearest AS MATERIALIZED (
        SELECT chunk_id, embedding <=> ${JSON.stringify(vector)}::vector AS distance
        FROM compatible_vectors
        WHERE vector_norm(embedding) > 0
        ORDER BY distance, chunk_id LIMIT 5
      )
      SELECT chunk.id AS "chunkId", law.id AS "documentId", law.identity, law.title,
        law.updated_at AS "documentUpdatedAt",
        law.effect_date AS "effectDate", law.effect_status AS "effectStatus",
        chunk.metadata #> '{legal,hierarchyPath}' AS "hierarchyPath",
        left(chunk.text, ${excerptLength}) AS excerpt,
        1 - nearest.distance AS score
      FROM nearest
      JOIN legal_document_chunks chunk ON chunk.id = nearest.chunk_id
      JOIN legal_documents law ON law.id = chunk.document_id
      ORDER BY nearest.distance, chunk.id
    `);
    return rows;
  });
