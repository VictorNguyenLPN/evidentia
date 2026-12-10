import type { SharedLegalEmbeddingStats } from '@lobechat/types';
import { asc, eq, sql } from 'drizzle-orm';

import {
  legalDocumentChunks,
  legalDocumentEmbeddings,
  legalDocuments,
} from '../schemas/legalDocument';
import type { LobeChatDatabase } from '../types';

const summaryFields = {
  documentType: sql<
    string | null
  >`${legalDocuments.metadata}->'legal'->'sourceMetadata'->>'document_type'`,
  effectDate: legalDocuments.effectDate,
  effectStatus: legalDocuments.effectStatus,
  id: legalDocuments.id,
  identity: legalDocuments.identity,
  issueDate: legalDocuments.issueDate,
  title: legalDocuments.title,
};

/** Global, curated read model. No user/private resource is joined or exposed here. */
export class LegalDocumentModel {
  constructor(private readonly db: LobeChatDatabase) {}

  // shortcut: this corpus has 306 documents; add cursor pagination before exceeding 500.
  list = () =>
    this.db
      .select(summaryFields)
      .from(legalDocuments)
      .orderBy(asc(legalDocuments.title))
      .limit(500);

  getEmbeddingStats = async (): Promise<SharedLegalEmbeddingStats> => {
    const {
      rows: [stats],
    } = await this.db.execute<SharedLegalEmbeddingStats & Record<string, unknown>>(sql`
      WITH corpus AS (
        SELECT ${legalDocuments.id} AS id,
          coalesce(jsonb_array_length(${legalDocuments.body}->'preamble'), 0) > 0
            OR coalesce(jsonb_array_length(${legalDocuments.body}->'sections'), 0) > 0 AS eligible
        FROM ${legalDocuments}
      ), chunk_counts AS (
        SELECT ${legalDocumentChunks.documentId} AS document_id, count(*) AS chunk_count
        FROM ${legalDocumentChunks}
        GROUP BY ${legalDocumentChunks.documentId}
      ), coverage AS (
        SELECT ${legalDocumentChunks.documentId} AS document_id, ${legalDocumentEmbeddings.provider} AS provider,
          ${legalDocumentEmbeddings.model} AS model, ${legalDocumentEmbeddings.dimensions} AS dimensions,
          count(*) AS vector_count, corpus.eligible AND count(*) = chunk_counts.chunk_count AS complete
        FROM ${legalDocumentEmbeddings}
        JOIN ${legalDocumentChunks} ON ${legalDocumentChunks.id} = ${legalDocumentEmbeddings.chunkId}
        JOIN corpus ON corpus.id = ${legalDocumentChunks.documentId}
        JOIN chunk_counts ON chunk_counts.document_id = corpus.id
        GROUP BY ${legalDocumentChunks.documentId}, ${legalDocumentEmbeddings.provider},
          ${legalDocumentEmbeddings.model}, ${legalDocumentEmbeddings.dimensions}, corpus.eligible, chunk_counts.chunk_count
      ), models AS (
        SELECT provider, model, dimensions,
          count(*) FILTER (WHERE complete)::int AS "documentCount", sum(vector_count)::int AS "vectorCount"
        FROM coverage
        GROUP BY provider, model, dimensions
      )
      SELECT
        (SELECT count(*) FILTER (WHERE eligible)::int FROM corpus) AS "eligibleDocumentCount",
        (SELECT count(*) FILTER (WHERE NOT eligible)::int FROM corpus) AS "metadataOnlyDocumentCount",
        (SELECT count(DISTINCT document_id) FILTER (WHERE complete)::int FROM coverage) AS "documentCount",
        (SELECT coalesce(sum(vector_count), 0)::int FROM coverage) AS "vectorCount",
        (SELECT coalesce(jsonb_agg(models ORDER BY provider, model, dimensions), '[]'::jsonb) FROM models) AS models
    `);
    return stats;
  };

  findById = async (id: string) => {
    const [document] = await this.db
      .select({
        ...summaryFields,
        body: legalDocuments.body,
        sourceUrl: legalDocuments.sourceUrl,
        warningCount: legalDocuments.warningCount,
      })
      .from(legalDocuments)
      .where(eq(legalDocuments.id, id));
    return document ?? null;
  };
}
