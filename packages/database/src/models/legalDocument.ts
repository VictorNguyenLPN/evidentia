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
import {
  type LegalDocumentReference,
  legalDocumentReferenceIds,
  legalDocumentSummaryFields,
} from './legalDocumentCatalogue';
import { isPublishedLegalChunk } from './legalDocumentIndex';

interface LegalEmbeddingInventory extends SharedLegalEmbeddingStats {
  configurations: SharedLegalEmbeddingConfigurationStats[];
}

// Evaluate the JSON body once per document before joining it to the embedding rows.
const embeddingCoverage = sql`
      WITH corpus AS MATERIALIZED (
        SELECT ${legalDocuments.id} AS id,
          coalesce(jsonb_array_length(${legalDocuments.body}->'preamble'), 0) > 0
            OR coalesce(jsonb_array_length(${legalDocuments.body}->'sections'), 0) > 0 AS eligible
        FROM ${legalDocuments}
      ), chunk_counts AS (
        SELECT ${legalDocumentChunks.documentId} AS document_id, count(*) AS chunk_count
        FROM ${legalDocumentChunks}
        WHERE ${isPublishedLegalChunk(legalDocumentChunks.metadata)}
        GROUP BY ${legalDocumentChunks.documentId}
      ), coverage AS (
        SELECT ${legalDocumentChunks.documentId} AS document_id, ${legalDocumentEmbeddings.model} AS model,
          ${legalDocumentEmbeddings.provider} AS provider, ${legalDocumentEmbeddings.dimensions} AS dimensions,
          count(*) AS vector_count, corpus.eligible AND count(*) = chunk_counts.chunk_count AS complete
        FROM ${legalDocumentEmbeddings}
        JOIN ${legalDocumentChunks} ON ${legalDocumentChunks.id} = ${legalDocumentEmbeddings.chunkId}
        JOIN corpus ON corpus.id = ${legalDocumentChunks.documentId}
        JOIN chunk_counts ON chunk_counts.document_id = corpus.id
        WHERE ${isPublishedLegalChunk(legalDocumentChunks.metadata)}
        GROUP BY ${legalDocumentChunks.documentId}, ${legalDocumentEmbeddings.provider},
          ${legalDocumentEmbeddings.model}, ${legalDocumentEmbeddings.dimensions}, corpus.eligible, chunk_counts.chunk_count
      ), configurations AS (
        SELECT model, provider, dimensions,
          count(*) FILTER (WHERE complete)::int AS "documentCount",
          sum(vector_count)::int AS "vectorCount"
        FROM coverage
        GROUP BY model, provider, dimensions
      )
`;

/** Global, curated read model. No user/private resource is joined or exposed here. */
export class LegalDocumentModel {
  constructor(private readonly db: Pick<LobeChatDatabase, 'execute' | 'select'>) {}

  /** Compatibility endpoint for existing callers. The catalogue uses `browseLegalDocuments`. */
  list = () =>
    this.db
      .select(legalDocumentSummaryFields)
      .from(legalDocuments)
      .orderBy(asc(legalDocuments.title))
      .limit(500);

  getEmbeddingStats = async (): Promise<SharedLegalEmbeddingStats> => {
    const { configurations: _, ...stats } = await this.getEmbeddingInventory();
    return stats;
  };

  getEmbeddingConfigurations = async () => {
    const { rows } = await this.db.execute<
      SharedLegalEmbeddingConfigurationStats & Record<string, unknown>
    >(sql`
      ${embeddingCoverage}
      SELECT * FROM configurations ORDER BY "documentCount" DESC, model, provider, dimensions
    `);
    return rows;
  };

  getEmbeddingInventory = async (): Promise<LegalEmbeddingInventory> => {
    const {
      rows: [stats],
    } = await this.db.execute<LegalEmbeddingInventory & Record<string, unknown>>(sql`
      ${embeddingCoverage}, models AS (
        SELECT model,
          count(DISTINCT document_id) FILTER (WHERE complete)::int AS "documentCount",
          sum(vector_count)::int AS "vectorCount"
        FROM coverage
        GROUP BY model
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

  findByReference = async (reference: LegalDocumentReference) => {
    const documents = await this.db
      .select({
        body: legalDocuments.body,
        effectDate: legalDocuments.effectDate,
        effectStatus: legalDocuments.effectStatus,
        id: legalDocuments.id,
        identity: legalDocuments.identity,
        title: legalDocuments.title,
        updatedAt: legalDocuments.updatedAt,
      })
      .from(legalDocuments)
      .where(sql`${legalDocuments.id} IN (${legalDocumentReferenceIds(reference)})`)
      .limit(2);
    return documents.length === 1 ? documents[0] : undefined;
  };

  findById = async (id: string) => {
    const [document] = await this.db
      .select({
        ...legalDocumentSummaryFields,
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
