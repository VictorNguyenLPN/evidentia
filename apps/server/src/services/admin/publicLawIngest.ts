import type { ModelRuntime } from '@lobechat/model-runtime';
import type { FilesConfigItem } from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, exists, notExists, sql } from 'drizzle-orm';
import { chunk, withTimeout } from 'es-toolkit';
import { ModelProvider } from 'model-bank';
import { z } from 'zod';

import { legalDocumentChunks, legalDocumentEmbeddings, legalDocuments } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { readPublicLawIngestConfig } from '@/server/services/publicLaw/search';
import type { AdminPublicLawIngestBatch, AdminPublicLawIngestInput } from '@/types/adminDatabase';

import {
  isCurrentPublicLawChunk,
  preparePublicLawIndex,
  publishPublicLawIndex,
} from './publicLawIndex';

export {
  previewPublicLawSearch,
  readPublicLawIngestConfig,
  readPublicLawIngestMode,
} from '@/server/services/publicLaw/search';

const EMBEDDING_BATCH_SIZE = 128;
const MAX_VECTOR_DIMENSIONS = 16_000;
const PROVIDER_TIMEOUT_MS = 20_000;
const hierarchySchema = z.array(z.string()).min(1);

const splitEmbeddingInput = (text: string) =>
  text.match(/[\s\S]{1,1800}(?:\s|$)|[\s\S]{1,1800}/gu) ?? [];

const storedEmbedding = (tx: LobeChatDatabase, selection: FilesConfigItem, dimensions?: number) =>
  tx
    .select({ id: legalDocumentEmbeddings.chunkId })
    .from(legalDocumentEmbeddings)
    .where(
      and(
        eq(legalDocumentEmbeddings.chunkId, legalDocumentChunks.id),
        eq(legalDocumentEmbeddings.provider, selection.provider),
        eq(legalDocumentEmbeddings.model, selection.model),
        dimensions ? eq(legalDocumentEmbeddings.dimensions, dimensions) : undefined,
      ),
    );

const processEmbeddingBatch = async (
  db: LobeChatDatabase,
  selection: FilesConfigItem,
  dimensions: number | undefined,
  createRuntime: () => Promise<ModelRuntime>,
  userId: string,
): Promise<AdminPublicLawIngestBatch> => {
  if (!dimensions) {
    const [completed] = await db
      .select({ dimensions: legalDocumentEmbeddings.dimensions, total: sql<number>`count(*)::int` })
      .from(legalDocumentEmbeddings)
      .innerJoin(legalDocumentChunks, eq(legalDocumentChunks.id, legalDocumentEmbeddings.chunkId))
      .innerJoin(legalDocuments, eq(legalDocuments.id, legalDocumentChunks.documentId))
      .where(
        and(
          isCurrentPublicLawChunk,
          eq(legalDocumentEmbeddings.model, selection.model),
          eq(legalDocumentEmbeddings.provider, selection.provider),
        ),
      )
      .groupBy(legalDocumentEmbeddings.dimensions)
      .having(
        sql`count(*) = (
        SELECT count(*) FROM legal_document_chunks
        JOIN legal_documents ON legal_documents.id = legal_document_chunks.document_id
        WHERE ${isCurrentPublicLawChunk}
      )`,
      )
      .orderBy(asc(legalDocumentEmbeddings.dimensions))
      .limit(1);
    if (completed) {
      if (!(await publishPublicLawIndex(db, selection, completed.dimensions)))
        return { preparedDocuments: 0, stage: 'preparing' };
      return { ...completed, embedded: completed.total, stage: 'embedding' };
    }
  }
  const candidates = await db
    .select({
      hierarchyPath: sql<unknown>`${legalDocumentChunks.metadata} #> '{legal,hierarchyPath}'`,
      id: legalDocumentChunks.id,
      text: legalDocumentChunks.text,
    })
    .from(legalDocumentChunks)
    .innerJoin(legalDocuments, eq(legalDocuments.id, legalDocumentChunks.documentId))
    .where(
      and(
        isCurrentPublicLawChunk,
        dimensions ? notExists(storedEmbedding(db, selection, dimensions)) : undefined,
      ),
    )
    .orderBy(
      ...(dimensions ? [] : [asc(exists(storedEmbedding(db, selection)))]),
      asc(legalDocumentChunks.id),
    )
    .limit(dimensions ? EMBEDDING_BATCH_SIZE : 1);

  if (candidates.length) {
    const sources: Array<{ id: string; parts: string[]; path: string }> = [];
    let inputCount = 0;
    for (const candidate of candidates) {
      const parts = splitEmbeddingInput(candidate.text.trim());
      const hierarchy = hierarchySchema.safeParse(candidate.hierarchyPath);
      if (!parts.length || !hierarchy.success)
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'A public law chunk is missing its path or source text',
        });
      if (sources.length && inputCount + parts.length > EMBEDDING_BATCH_SIZE) break;
      sources.push({ id: candidate.id, parts, path: hierarchy.data.join(' | ') });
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
          sources.flatMap(({ parts, path }) => parts.map((part) => `${path}\n\n${part}`)),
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
              (vector) =>
                vector.length !== size ||
                vector.some((value) => !Number.isFinite(value)) ||
                vector.every((value) => value === 0),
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
      // Pool parts in place to keep one embedding for a long legal provision.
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
    if (embeddings.some(({ embedding }) => embedding.every((value) => value === 0)))
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: 'A legal provision returned a zero vector',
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
    .where(isCurrentPublicLawChunk);
  if (counts.embedded === counts.total && !(await publishPublicLawIndex(db, selection, dimensions)))
    return { preparedDocuments: 0, stage: 'preparing' };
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

  const preparedDocuments = await preparePublicLawIndex(db);
  // The operation lease owns the embedding batch. Keep network waits outside PostgreSQL transactions.
  return preparedDocuments
    ? { preparedDocuments, stage: 'preparing' }
    : processEmbeddingBatch(db, selection, input.dimensions, createRuntime, userId);
};
