import type { FilesConfigItem } from '@lobechat/types';
import { sql } from 'drizzle-orm';

import type { LobeChatDatabase } from '../types';
import { canonicalLegalSource } from './legalDocumentCatalogue';
import { isPublishedLegalChunk } from './legalDocumentIndex';

export interface LegalDocumentSearchHit {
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

type LegalArticleReference = { article: string; clause?: string; points?: string[] } & (
  | { identity: string; title?: never; year?: never }
  | { identity?: never; title: string; year: string }
);

export const findLegalDocumentArticleChunks = async (
  db: LobeChatDatabase,
  { article, clause, identity, points, title, year }: LegalArticleReference,
  excerptLength: number,
  limit?: number,
) => {
  const candidateLimit = Math.max(5, limit ?? 5);
  const articlePattern = `^Điều[[:space:]]+${article}([[:space:].:–—-]|$)`;
  const matchingDocuments =
    identity !== undefined
      ? sql`SELECT id FROM legal_documents WHERE upper(identity) = upper(${identity})`
      : sql`SELECT id FROM (
          SELECT id, min(upper(identity)) OVER () = max(upper(identity)) OVER () AS unambiguous
          FROM legal_documents
          WHERE left(issue_date, 4) = ${year}
            AND regexp_replace(trim(CASE WHEN right(lower(title), length(identity) + 4) = ' số ' || lower(identity)
              THEN left(lower(title), -length(identity) - 4) ELSE lower(title) END),
              '[[:space:]]+', ' ', 'g') = lower(${title?.trim().replaceAll(/\s+/g, ' ')})
        ) AS editions WHERE unambiguous`;
  const hierarchy = sql`CASE
    WHEN jsonb_typeof(chunk.metadata #> '{legal,hierarchyPath}') = 'array'
    THEN chunk.metadata #> '{legal,hierarchyPath}'
    ELSE '[]'::jsonb END`;
  const clauseFilter = clause
    ? sql`AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(${hierarchy}) AS heading
        WHERE heading ~* ${`^Khoản[[:space:]]+${clause}([[:space:].:–—-]|$)`})`
    : sql.empty();
  const pointFilter = points?.length
    ? sql`AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(${hierarchy}) AS heading
        WHERE heading ~* ${`^Điểm[[:space:]]+(${points.join('|')})([[:space:].:),–—-]|$)`})`
    : sql.empty();
  // An article overview should cover distinct clauses before taking more points from one clause.
  const diversify = limit !== undefined && !clause && !points?.length;
  const clauseNumber = diversify
    ? sql`(SELECT substring(heading FROM '(?i)^Khoản[[:space:]]+([0-9]+[a-z]?)([[:space:].:–—-]|$)')
         FROM jsonb_array_elements_text(${hierarchy}) AS heading
         WHERE heading ~* '^Khoản[[:space:]]+[0-9]+' LIMIT 1)`
    : sql`NULL`;
  const clauseRank = diversify
    ? sql`row_number() OVER (PARTITION BY document_id, clause_number ORDER BY index, id)`
    : sql`0`;
  const source = canonicalLegalSource(sql`law.source_url`, sql`law.id`);
  const amendmentSource = canonicalLegalSource(sql`amending_law.source_url`, sql`amending_law.id`);
  const query = sql`
    WITH matching AS MATERIALIZED (
      SELECT id, "chunkMeta", "lawMeta", ${clauseRank} AS clause_rank FROM (
        SELECT DISTINCT ON (${source}, law.source_sha256, ${hierarchy}, chunk.text)
          chunk.id, chunk.metadata AS "chunkMeta", law.metadata AS "lawMeta",
          law.id AS document_id, chunk.index, ${clauseNumber} AS clause_number
        FROM legal_documents law
        JOIN legal_document_chunks chunk ON chunk.document_id = law.id
        WHERE law.id IN (${matchingDocuments})
          AND ${isPublishedLegalChunk(sql`chunk.metadata`)}
          AND EXISTS (SELECT 1 FROM jsonb_array_elements_text(${hierarchy}) AS heading
            WHERE heading ~* ${articlePattern})
          ${clauseFilter}
          ${pointFilter}
        ORDER BY ${source}, law.source_sha256, ${hierarchy}, chunk.text, law.id, chunk.index
      ) AS distinct_matches
      ORDER BY clause_rank, document_id, index, id
      LIMIT ${candidateLimit}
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
          LIMIT ${candidateLimit}
        ) AS replacement
        ORDER BY ${amendmentSource}, amending_law.source_sha256,
          amendment_refs."provisionId", replacement.text, replacement.id
      ) AS distinct_amendments
      ORDER BY id
      LIMIT ${candidateLimit}
    ), sources AS (
      SELECT id, 0 AS priority, 0 AS clause_rank FROM amendments
      UNION ALL
      SELECT id, 1 AS priority, clause_rank FROM matching
    )
    SELECT chunk.id AS "chunkId", law.id AS "documentId", law.identity, law.title,
      law.updated_at AS "documentUpdatedAt",
      law.effect_date AS "effectDate", law.effect_status AS "effectStatus",
      chunk.metadata #> '{legal,hierarchyPath}' AS "hierarchyPath",
      left(chunk.text, ${excerptLength}) AS excerpt, 1::float AS score
    FROM sources
    JOIN legal_document_chunks chunk ON chunk.id = sources.id
    JOIN legal_documents law ON law.id = chunk.document_id
    ORDER BY sources.priority, sources.clause_rank, law.id, chunk.index, chunk.id
    LIMIT ${limit ?? null}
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
  pureCosine = false,
  limit = 5,
) =>
  db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('statement_timeout', '5000', true)`);
    const sourceKey = sql`source, law.source_sha256, hierarchy, excerpt`;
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
        ORDER BY distance, chunk_id LIMIT ${pureCosine ? limit : Math.max(20, limit)}
      ), hits AS (
        SELECT ${pureCosine ? sql.empty() : sql`DISTINCT ON (${sourceKey})`}
          chunk.id, nearest.distance, source, hierarchy, excerpt
        FROM nearest
        JOIN legal_document_chunks chunk ON chunk.id = nearest.chunk_id
        JOIN legal_documents law ON law.id = chunk.document_id
        CROSS JOIN LATERAL (
          SELECT ${canonicalLegalSource(sql`law.source_url`, sql`law.id`)} AS source,
            chunk.metadata #> '{legal,hierarchyPath}' AS hierarchy,
            left(chunk.text, ${excerptLength}) AS excerpt
        ) identity
        ORDER BY ${pureCosine ? sql.empty() : sql`${sourceKey},`} nearest.distance, chunk.id
      )
      SELECT chunk.id AS "chunkId", law.id AS "documentId", law.identity, law.title,
        law.updated_at AS "documentUpdatedAt",
        law.effect_date AS "effectDate", law.effect_status AS "effectStatus",
        hits.hierarchy AS "hierarchyPath",
        hits.excerpt,
        1 - hits.distance AS score
      FROM hits
      JOIN legal_document_chunks chunk ON chunk.id = hits.id
      JOIN legal_documents law ON law.id = chunk.document_id
      ORDER BY hits.distance, chunk.id LIMIT ${limit}
    `);
    return rows;
  });
