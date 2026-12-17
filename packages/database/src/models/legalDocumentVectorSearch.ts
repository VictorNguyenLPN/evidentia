import type { FilesConfigItem } from '@lobechat/types';
import { sql } from 'drizzle-orm';

import type { LobeChatDatabase } from '../types';
import { canonicalLegalSource } from './legalDocumentCatalogue';
import { isPublishedLegalChunk } from './legalDocumentIndex';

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
  const source = canonicalLegalSource(sql`law.source_url`, sql`law.id`);
  const amendmentSource = canonicalLegalSource(sql`amending_law.source_url`, sql`amending_law.id`);
  const query = sql`
    WITH matching AS MATERIALIZED (
      SELECT id, "chunkMeta", "lawMeta" FROM (
        SELECT DISTINCT ON (${source}, law.source_sha256, ${hierarchy}, chunk.text)
          chunk.id, chunk.metadata AS "chunkMeta", law.metadata AS "lawMeta",
          law.id AS document_id, chunk.index
        FROM legal_documents law
        JOIN legal_document_chunks chunk ON chunk.document_id = law.id
        WHERE upper(law.identity) = upper(${identity})
          AND ${isPublishedLegalChunk(sql`chunk.metadata`)}
          AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(${hierarchy}) AS heading
            WHERE heading ~* ${articlePattern})
          ${clauseFilter}
        ORDER BY ${source}, law.source_sha256, ${hierarchy}, chunk.text, law.id, chunk.index
      ) AS distinct_matches
      ORDER BY document_id, index
      LIMIT 5
    ), amendment_refs AS MATERIALIZED (
      SELECT DISTINCT version #>> '{sourcePayload,source_doc_title}' AS title,
        version #>> '{sourcePayload,source_provision_id}' AS "provisionId"
      FROM matching
      CROSS JOIN LATERAL jsonb_path_query("chunkMeta", '$.legal.versionRefs[*]') AS ref
      JOIN LATERAL jsonb_path_query("lawMeta", '$.legal.provisionVersions[*]') AS version
        ON version->>'eventKey' = ref->>'eventKey'
    ), amendments AS (
      SELECT id FROM (
        SELECT DISTINCT ON (${amendmentSource}, amending_law.source_sha256,
          amendment_refs."provisionId", replacement.text)
          replacement.id
        FROM amendment_refs
        JOIN legal_documents amending_law
          ON amending_law.title = amendment_refs.title
        CROSS JOIN LATERAL (
          SELECT id, text FROM legal_document_chunks
          WHERE document_id = amending_law.id
            AND ${isPublishedLegalChunk(sql`metadata`)}
            AND (
              metadata #>> '{legal,provisionId}' = amendment_refs."provisionId"
              OR (metadata #> '{legal,provisionIds}') ? amendment_refs."provisionId"
            )
          ORDER BY index
          LIMIT 5
        ) AS replacement
        ORDER BY ${amendmentSource}, amending_law.source_sha256,
          amendment_refs."provisionId", replacement.text, replacement.id
      ) AS distinct_amendments
      ORDER BY id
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
        SELECT vectors.chunk_id, vectors.embedding
        FROM legal_document_embeddings vectors
        JOIN legal_document_chunks chunk ON chunk.id = vectors.chunk_id
        WHERE vectors.provider = ${provider} AND vectors.model = ${model} AND vectors.dimensions = ${vector.length}
          AND ${isPublishedLegalChunk(sql`chunk.metadata`)}
      ), nearest AS MATERIALIZED (
        SELECT chunk_id, embedding <=> ${JSON.stringify(vector)}::vector AS distance
        FROM compatible_vectors
        WHERE vector_norm(embedding) > 0
        ORDER BY distance, chunk_id LIMIT 20
      ), distinct_hits AS (
        SELECT DISTINCT ON (source, law.source_sha256, hierarchy, excerpt)
          chunk.id, nearest.distance, source, hierarchy, excerpt
        FROM nearest
        JOIN legal_document_chunks chunk ON chunk.id = nearest.chunk_id
        JOIN legal_documents law ON law.id = chunk.document_id
        CROSS JOIN LATERAL (
          SELECT ${canonicalLegalSource(sql`law.source_url`, sql`law.id`)} AS source,
            chunk.metadata #> '{legal,hierarchyPath}' AS hierarchy,
            left(chunk.text, ${excerptLength}) AS excerpt
        ) identity
        ORDER BY source, law.source_sha256, hierarchy, excerpt, nearest.distance, chunk.id
      )
      SELECT chunk.id AS "chunkId", law.id AS "documentId", law.identity, law.title,
        law.updated_at AS "documentUpdatedAt",
        law.effect_date AS "effectDate", law.effect_status AS "effectStatus",
        distinct_hits.hierarchy AS "hierarchyPath",
        distinct_hits.excerpt,
        1 - distinct_hits.distance AS score
      FROM distinct_hits
      JOIN legal_document_chunks chunk ON chunk.id = distinct_hits.id
      JOIN legal_documents law ON law.id = chunk.document_id
      ORDER BY distinct_hits.distance, chunk.id LIMIT 5
    `);
    return rows;
  });
