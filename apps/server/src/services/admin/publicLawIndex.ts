import type { FilesConfigItem } from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, sql } from 'drizzle-orm';

import {
  isPendingLegalChunk,
  isPublishedLegalChunk,
  PUBLIC_LAW_INDEX_ID,
} from '@/database/models/legalDocumentIndex';
import { legalDocumentChunks, legalDocumentIndexState, legalDocuments } from '@/database/schemas';
import { legalDocumentRelations } from '@/database/schemas/legalDocumentRelations';
import type { LobeChatDatabase, Transaction } from '@/database/types';
import { insertInBatches } from '@/database/utils/batchInsert';

import { buildPublicLawChunks } from './publicLawDocumentChunks';

const DOCUMENT_BATCH_SIZE = 16;
const INDEX_VERSION = '3';
const hasLegalText = sql`(coalesce(jsonb_array_length(${legalDocuments.body}->'preamble'), 0) > 0
  OR coalesce(jsonb_array_length(${legalDocuments.body}->'sections'), 0) > 0)`;
const revision = sql<string>`${INDEX_VERSION} || ':' || ${legalDocuments.sourceSha256}
  || ':' || extract(epoch FROM ${legalDocuments.updatedAt})::text`;

export const isCurrentPublicLawChunk = sql`${legalDocumentChunks.metadata}->>'publicLawIndexRevision' = (${revision})`;
const needsPreparation = sql`${hasLegalText} AND NOT EXISTS (
  SELECT 1 FROM ${legalDocumentChunks}
  WHERE ${legalDocumentChunks.documentId} = ${legalDocuments.id} AND ${isCurrentPublicLawChunk}
)`;

const lockIndex = async (tx: Transaction) => {
  const {
    rows: [lock],
  } = await tx.execute<{ locked: boolean }>(sql`
    SELECT pg_try_advisory_xact_lock(hashtext('evidentia:public-law-ingest')::bigint) AS locked
  `);
  if (!lock.locked)
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'Another Public Laws ingest batch is running',
    });
};

export const preparePublicLawIndex = (db: LobeChatDatabase) =>
  db.transaction(async (tx) => {
    await lockIndex(tx);
    const documents = await tx
      .select({
        body: legalDocuments.body,
        id: legalDocuments.id,
        paragraphProvenance: sql<unknown>`${legalDocuments.metadata} #> '{legal,paragraphProvenance}'`,
        revision,
        sectionReferences: sql<unknown>`${legalDocuments.metadata} #> '{legal,sectionReferences}'`,
        title: legalDocuments.title,
      })
      .from(legalDocuments)
      .where(needsPreparation)
      .orderBy(asc(legalDocuments.id))
      .limit(DOCUMENT_BATCH_SIZE)
      .for('update');

    for (const document of documents) {
      const chunks = buildPublicLawChunks(document).map(({ index, metadata, text }) => ({
        documentId: document.id,
        id: JSON.stringify(['public-law-section', document.id, document.revision, index]),
        index,
        metadata: {
          ...metadata,
          publicLawIndexPending: true,
          publicLawIndexRevision: document.revision,
        },
        text,
      }));
      if (!chunks.length)
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'A public law is missing source text',
        });
      await tx
        .delete(legalDocumentChunks)
        .where(
          and(
            eq(legalDocumentChunks.documentId, document.id),
            isPendingLegalChunk(legalDocumentChunks.metadata),
          ),
        );
      await insertInBatches(chunks, (batch) =>
        tx.insert(legalDocumentChunks).values(batch).onConflictDoNothing(),
      );

      // Only reuse vectors built from the same embedding format, path and text.
      await tx.execute(sql`
        INSERT INTO legal_document_embeddings (chunk_id, provider, model, embedding)
        SELECT pending.id, vectors.provider, vectors.model, vectors.embedding
        FROM legal_document_chunks pending
        JOIN legal_document_chunks live ON live.document_id = pending.document_id
          AND live.text = pending.text AND ${isPublishedLegalChunk(sql`live.metadata`)}
          AND split_part(live.metadata->>'publicLawIndexRevision', ':', 1) = ${INDEX_VERSION}
          AND live.metadata #> '{legal,hierarchyPath}' = pending.metadata #> '{legal,hierarchyPath}'
        JOIN legal_document_embeddings vectors ON vectors.chunk_id = live.id
        WHERE pending.document_id = ${document.id} AND ${isPendingLegalChunk(sql`pending.metadata`)}
          AND vector_norm(vectors.embedding) > 0
        ON CONFLICT DO NOTHING
      `);
    }
    return documents.length;
  });

export const publishPublicLawIndex = (
  db: LobeChatDatabase,
  { model, provider }: FilesConfigItem,
  dimensions: number,
) =>
  db.transaction(async (tx) => {
    await lockIndex(tx);
    const {
      rows: [{ outdated }],
    } = await tx.execute<{ outdated: boolean }>(sql`
      SELECT EXISTS (
        SELECT 1 FROM legal_documents
        WHERE ${needsPreparation}
      ) OR EXISTS (
        SELECT 1 FROM legal_document_chunks
        JOIN legal_documents ON legal_documents.id = legal_document_chunks.document_id
        WHERE ${isCurrentPublicLawChunk} AND ${isPendingLegalChunk(legalDocumentChunks.metadata)}
          AND NOT EXISTS (
            SELECT 1 FROM legal_document_embeddings vectors
            WHERE vectors.chunk_id = legal_document_chunks.id AND vectors.model = ${model}
              AND vectors.provider = ${provider} AND vectors.dimensions = ${dimensions}
          )
      ) AS outdated
    `);
    if (outdated) return false;

    await tx.execute(sql`
      DELETE FROM legal_document_chunks old
      WHERE ${isPublishedLegalChunk(sql`old.metadata`)} AND EXISTS (
        SELECT 1 FROM legal_document_chunks
        JOIN legal_documents ON legal_documents.id = legal_document_chunks.document_id
        WHERE legal_document_chunks.document_id = old.document_id AND ${isCurrentPublicLawChunk}
          AND ${isPendingLegalChunk(legalDocumentChunks.metadata)}
      )
    `);
    await tx.execute(sql`
      UPDATE legal_document_chunks SET metadata = legal_document_chunks.metadata - 'publicLawIndexPending'
      FROM legal_documents WHERE legal_documents.id = legal_document_chunks.document_id
        AND ${isCurrentPublicLawChunk} AND ${isPendingLegalChunk(legalDocumentChunks.metadata)}
    `);
    await tx.refreshMaterializedView(legalDocumentRelations).concurrently();
    await tx
      .insert(legalDocumentIndexState)
      .values({ id: PUBLIC_LAW_INDEX_ID, revision: 1 })
      .onConflictDoUpdate({
        set: { revision: sql`${legalDocumentIndexState.revision} + 1` },
        target: legalDocumentIndexState.id,
      });
    return true;
  });
