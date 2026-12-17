import type { ModelRuntime } from '@lobechat/model-runtime';
import type { FilesConfigItem } from '@lobechat/types';
import { legalDocumentMarkdown } from '@lobechat/utils/legalDocument';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, exists, notExists, sql } from 'drizzle-orm';
import { chunk, withTimeout } from 'es-toolkit';
import { ModelProvider } from 'model-bank';

import { legalDocumentChunks, legalDocumentEmbeddings, legalDocuments } from '@/database/schemas';
import type { LobeChatDatabase, Transaction } from '@/database/types';
import { insertInBatches } from '@/database/utils/batchInsert';
import { readPublicLawIngestConfig } from '@/server/services/publicLaw/search';
import type { AdminPublicLawIngestBatch, AdminPublicLawIngestInput } from '@/types/adminDatabase';

export {
  previewPublicLawSearch,
  readPublicLawIngestConfig,
  readPublicLawIngestMode,
} from '@/server/services/publicLaw/search';

const DOCUMENT_BATCH_SIZE = 16;
const EMBEDDING_BATCH_SIZE = 16;
const MAX_VECTOR_DIMENSIONS = 16_000;
const PROVIDER_TIMEOUT_MS = 20_000;

const hasLegalText = sql`(coalesce(jsonb_array_length(${legalDocuments.body}->'preamble'), 0) > 0
  OR coalesce(jsonb_array_length(${legalDocuments.body}->'sections'), 0) > 0)`;

const splitIngestText = (text: string) =>
  text.match(/[\s\S]{1,1800}(?:\s|$)|[\s\S]{1,1800}/gu) ?? [];

const prepareMissingChunks = async (tx: Transaction) => {
  const documents = await tx
    .select({ body: legalDocuments.body, id: legalDocuments.id })
    .from(legalDocuments)
    .where(
      and(
        hasLegalText,
        notExists(
          tx
            .select({ id: legalDocumentChunks.id })
            .from(legalDocumentChunks)
            .where(eq(legalDocumentChunks.documentId, legalDocuments.id)),
        ),
      ),
    )
    .orderBy(asc(legalDocuments.id))
    .limit(DOCUMENT_BATCH_SIZE)
    .for('update');
  for (const document of documents) {
    const text = legalDocumentMarkdown(document.body).trim();
    const parts = splitIngestText(text);
    if (!parts.length) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'A public law is missing source text',
      });
    }
    const chunks = parts.map((part, index) => ({
      documentId: document.id,
      id: JSON.stringify(['public-law-ingest', document.id, index]),
      index,
      metadata: {},
      text: part,
    }));
    await insertInBatches(chunks, (batch) =>
      tx.insert(legalDocumentChunks).values(batch).onConflictDoNothing(),
    );
  }
  return documents.length;
};

const storedEmbedding = (
  tx: LobeChatDatabase | Transaction,
  selection: FilesConfigItem,
  dimensions: number,
) =>
  tx
    .select({ id: legalDocumentEmbeddings.chunkId })
    .from(legalDocumentEmbeddings)
    .where(
      and(
        eq(legalDocumentEmbeddings.chunkId, legalDocumentChunks.id),
        eq(legalDocumentEmbeddings.provider, selection.provider),
        eq(legalDocumentEmbeddings.model, selection.model),
        eq(legalDocumentEmbeddings.dimensions, dimensions),
      ),
    );

const processEmbeddingBatch = async (
  db: LobeChatDatabase,
  selection: FilesConfigItem,
  dimensions: number | undefined,
  createRuntime: () => Promise<ModelRuntime>,
  userId: string,
): Promise<AdminPublicLawIngestBatch> => {
  const candidates = await db
    .select({ id: legalDocumentChunks.id, text: legalDocumentChunks.text })
    .from(legalDocumentChunks)
    .innerJoin(legalDocuments, eq(legalDocuments.id, legalDocumentChunks.documentId))
    .where(
      and(
        hasLegalText,
        dimensions ? notExists(storedEmbedding(db, selection, dimensions)) : undefined,
      ),
    )
    .orderBy(asc(legalDocumentChunks.id))
    .limit(dimensions ? EMBEDDING_BATCH_SIZE : 1);

  if (candidates.length) {
    const sources: Array<{ id: string; parts: string[] }> = [];
    let inputCount = 0;
    for (const candidate of candidates) {
      const parts = splitIngestText(candidate.text.trim());
      if (!parts.length)
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'A public law is missing source text',
        });
      if (sources.length && inputCount + parts.length > EMBEDDING_BATCH_SIZE) break;
      sources.push({ id: candidate.id, parts });
      inputCount += parts.length;
    }

    const signal = AbortSignal.timeout(PROVIDER_TIMEOUT_MS);
    let result;
    try {
      result = await withTimeout(async () => {
        const runtime = await createRuntime();
        const vectors: number[][] = [];
        let size = dimensions;
        for (const input of chunk(
          sources.flatMap(({ parts }) => parts),
          EMBEDDING_BATCH_SIZE,
        )) {
          const batch = await runtime.embeddings(
            { input, model: selection.model },
            { signal, user: userId },
          );
          size ??= batch?.[0]?.length;
          if (
            !batch ||
            batch.length !== input.length ||
            !size ||
            size > MAX_VECTOR_DIMENSIONS ||
            batch.some(
              (vector) => vector.length !== size || vector.some((value) => !Number.isFinite(value)),
            )
          ) {
            throw new TRPCError({
              code: 'BAD_GATEWAY',
              message: 'The provider returned invalid or incompatible vectors',
            });
          }
          vectors.push(...batch);
        }
        return { size, vectors };
      }, PROVIDER_TIMEOUT_MS);
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Embedding request failed' });
    }

    dimensions = result.size;
    let offset = 0;
    const embeddings = sources.map(({ id, parts }) => {
      const vectors = result.vectors.slice(offset, offset + parts.length);
      offset += parts.length;
      const textLength = parts.reduce((length, part) => length + part.length, 0);
      // Older source units can exceed a provider's input window. Pool their parts in place.
      const embedding =
        vectors.length === 1
          ? vectors[0]
          : vectors[0].map((_, dimension) =>
              vectors.reduce(
                (value, vector, index) =>
                  value + vector[dimension] * (parts[index].length / textLength),
                0,
              ),
            );
      return { ...selection, chunkId: id, embedding };
    });
    await db.insert(legalDocumentEmbeddings).values(embeddings).onConflictDoNothing();
  }

  if (!dimensions) return { dimensions: null, embedded: 0, stage: 'embedding', total: 0 };
  const [counts] = await db
    .select({
      embedded: sql<number>`count(*) FILTER (WHERE ${exists(storedEmbedding(db, selection, dimensions))})::int`,
      total: sql<number>`count(*)::int`,
    })
    .from(legalDocumentChunks)
    .innerJoin(legalDocuments, eq(legalDocuments.id, legalDocumentChunks.documentId))
    .where(hasLegalText);
  return { dimensions, stage: 'embedding', ...counts };
};

export const ingestPublicLawBatch = async (
  db: LobeChatDatabase,
  userId: string,
  input: AdminPublicLawIngestInput,
): Promise<AdminPublicLawIngestBatch> => {
  const config = await readPublicLawIngestConfig(db);
  const selection = config.mode === 'environment' ? config.selection : input.selection;
  if (!selection || config.mode === 'invalid') {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Select an embedding provider and model',
    });
  }
  if (
    input.dimensions &&
    (selection.provider !== input.selection?.provider || selection.model !== input.selection.model)
  ) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'The embedding configuration changed',
    });
  }
  if (config.mode === 'managed') {
    const provider = config.providers.find(({ id }) => id === selection.provider);
    if (!provider?.models.some(({ id }) => id === selection.model)) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'The selected embedding provider or model is no longer enabled',
      });
    }
  } else if (!Object.values<string>(ModelProvider).includes(selection.provider)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown server model provider' });
  }

  const createRuntime = async () => {
    const { initManagedProviderRuntime, initModelRuntimeWithUserPayloadAsync } =
      await import('@/server/modules/ModelRuntime');
    return config.mode === 'managed'
      ? initManagedProviderRuntime(db, userId, selection.provider)
      : initModelRuntimeWithUserPayloadAsync(selection.provider, {});
  };

  const preparedDocuments = await db.transaction(async (tx) => {
    const {
      rows: [lock],
    } = await tx.execute<{ locked: boolean }>(sql`
      SELECT pg_try_advisory_xact_lock(hashtext('evidentia:public-law-ingest')::bigint) AS locked
    `);
    if (!lock.locked) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'Another Public Laws ingest batch is running',
      });
    }
    return prepareMissingChunks(tx);
  });
  // The operation lease owns the embedding batch. Keep network waits outside PostgreSQL transactions.
  return preparedDocuments
    ? { preparedDocuments, stage: 'preparing' }
    : processEmbeddingBatch(db, selection, input.dimensions, createRuntime, userId);
};
