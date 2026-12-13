import type {
  SharedLegalEmbeddingConfigurationStats,
  SharedLegalEmbeddingStats,
} from '@lobechat/types';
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

interface LegalEmbeddingInventory extends SharedLegalEmbeddingStats {
  configurations: SharedLegalEmbeddingConfigurationStats[];
}

/** Global, curated read model. No user/private resource is joined or exposed here. */
export class LegalDocumentModel {
  constructor(private readonly db: Pick<LobeChatDatabase, 'execute' | 'select'>) {}

  // shortcut: this corpus has 306 documents; add cursor pagination before exceeding 500.
  list = () =>
    this.db
      .select(summaryFields)
      .from(legalDocuments)
      .orderBy(asc(legalDocuments.title))
      .limit(500);

  getEmbeddingStats = async (): Promise<SharedLegalEmbeddingStats> => {
    const { configurations: _, ...stats } = await this.getEmbeddingInventory();
    return stats;
  };

  getEmbeddingInventory = async (): Promise<LegalEmbeddingInventory> => {
    const {
      rows: [stats],
    } = await this.db.execute<LegalEmbeddingInventory & Record<string, unknown>>(sql`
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
        SELECT ${legalDocumentChunks.documentId} AS document_id, ${legalDocumentEmbeddings.model} AS model,
          ${legalDocumentEmbeddings.provider} AS provider, ${legalDocumentEmbeddings.dimensions} AS dimensions,
          count(*) AS vector_count, corpus.eligible AND count(*) = chunk_counts.chunk_count AS complete
        FROM ${legalDocumentEmbeddings}
        JOIN ${legalDocumentChunks} ON ${legalDocumentChunks.id} = ${legalDocumentEmbeddings.chunkId}
        JOIN corpus ON corpus.id = ${legalDocumentChunks.documentId}
        JOIN chunk_counts ON chunk_counts.document_id = corpus.id
        GROUP BY ${legalDocumentChunks.documentId}, ${legalDocumentEmbeddings.provider},
          ${legalDocumentEmbeddings.model}, ${legalDocumentEmbeddings.dimensions}, corpus.eligible, chunk_counts.chunk_count
      ), models AS (
        SELECT model,
          count(DISTINCT document_id) FILTER (WHERE complete)::int AS "documentCount",
          sum(vector_count)::int AS "vectorCount"
        FROM coverage
        GROUP BY model
      ), configurations AS (
        SELECT model, provider, dimensions,
          count(*) FILTER (WHERE complete)::int AS "documentCount",
          sum(vector_count)::int AS "vectorCount"
        FROM coverage
        GROUP BY model, provider, dimensions
      )
      SELECT
        (SELECT count(*) FILTER (WHERE eligible)::int FROM corpus) AS "eligibleDocumentCount",
        (SELECT count(*) FILTER (WHERE NOT eligible)::int FROM corpus) AS "metadataOnlyDocumentCount",
        (SELECT count(DISTINCT document_id) FILTER (WHERE complete)::int FROM coverage) AS "documentCount",
        (SELECT coalesce(sum(vector_count), 0)::int FROM coverage) AS "vectorCount",
        (SELECT coalesce(jsonb_agg(models ORDER BY "documentCount" DESC, model), '[]'::jsonb) FROM models) AS models,
        (SELECT coalesce(jsonb_agg(configurations ORDER BY "documentCount" DESC, model, provider, dimensions), '[]'::jsonb)
          FROM configurations) AS configurations
    `);
    return stats;
  };

  findById = async (id: string) => {
    const [document] = await this.db
      .select({
        ...summaryFields,
        body: legalDocuments.body,
        sourceUrl: legalDocuments.sourceUrl,
        updatedAt: legalDocuments.updatedAt,
        warningCount: legalDocuments.warningCount,
      })
      .from(legalDocuments)
      .where(eq(legalDocuments.id, id));
    return document ?? null;
  };
}
