import type { FilesConfigItem } from '@lobechat/types';
import { sql } from 'drizzle-orm';

import type { LobeChatDatabase } from '../types';

export const searchLegalDocumentVectors = async (
  db: LobeChatDatabase,
  { model, provider }: FilesConfigItem,
  vector: number[],
  excerptLength: number,
) =>
  db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('statement_timeout', '5000', true)`);
    const { rows } = await tx.execute<{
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
      verificationStatus: string | null;
    }>(sql`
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
        law.metadata #>> '{quality,verificationStatus}' AS "verificationStatus",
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
