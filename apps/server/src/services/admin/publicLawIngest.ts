import { createHash } from 'node:crypto';

import { getModelPropertyWithFallback } from '@lobechat/model-runtime/getModelPropertyWithFallback';
import type { FilesConfigItem } from '@lobechat/types';
import { legalDocumentMarkdown } from '@lobechat/utils/legalDocument';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, exists, notExists, sql } from 'drizzle-orm';
import { chunk, withTimeout } from 'es-toolkit';
import { LOBE_DEFAULT_MODEL_LIST, ModelProvider } from 'model-bank';
import { AiProviderBaseURLSchema } from 'model-bank/aiProvider';
import { DEFAULT_MODEL_PROVIDER_LIST } from 'model-bank/modelProviders';
import { z } from 'zod';

import { ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER } from '@/const/admin';
import { legalDocumentChunks, legalDocumentEmbeddings, legalDocuments } from '@/database/schemas';
import type { LobeChatDatabase, Transaction } from '@/database/types';
import { insertInBatches } from '@/database/utils/batchInsert';
import { knowledgeEnv } from '@/envs/knowledge';
import { parseFilesConfig } from '@/server/globalConfig/parseFilesConfig';
import type {
  AdminPublicLawIngestBatch,
  AdminPublicLawIngestConfig,
  AdminPublicLawIngestInput,
  AdminPublicLawProviderCredentials,
  AdminPublicLawProviderInput,
} from '@/types/adminDatabase';

const DOCUMENT_BATCH_SIZE = 16;
const EMBEDDING_BATCH_SIZE = 16;
const MAX_VECTOR_DIMENSIONS = 16_000;
const PROVIDER_TIMEOUT_MS = 20_000;
const fetchedModelSchema = z.object({
  id: z.string().min(1).max(250),
  type: z.string().nullish(),
});

const manualConfig = {
  mode: 'manual',
  providers: DEFAULT_MODEL_PROVIDER_LIST.map(({ id, name }) => ({ id, name })).sort((a, b) =>
    a.name.localeCompare(b.name),
  ),
} satisfies AdminPublicLawIngestConfig;

interface ProviderTarget {
  apiKey?: string;
  baseURL?: string;
  id: string;
  runtimeProvider: string;
}

const hasLegalText = sql`(coalesce(jsonb_array_length(${legalDocuments.body}->'preamble'), 0) > 0
  OR coalesce(jsonb_array_length(${legalDocuments.body}->'sections'), 0) > 0)`;

export const readPublicLawIngestConfig = (): AdminPublicLawIngestConfig => {
  const raw = knowledgeEnv.DEFAULT_FILES_CONFIG?.trim();
  if (!raw) return manualConfig;
  try {
    const selection = parseFilesConfig(raw).embeddingModel;
    return selection ? { mode: 'environment', selection } : manualConfig;
  } catch {
    return { mode: 'invalid' };
  }
};

const assertProvider = (provider: string) => {
  if (!Object.values<string>(ModelProvider).includes(provider)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown server model provider' });
  }
};

const resolveManualProvider = ({
  apiKey,
  baseURL,
  provider,
}: AdminPublicLawProviderInput): ProviderTarget => {
  if (provider !== ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER) {
    assertProvider(provider);
    return { apiKey, id: provider, runtimeProvider: provider };
  }

  if (!baseURL || !AiProviderBaseURLSchema.safeParse(baseURL).success) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Enter a valid provider URL' });
  }
  const url = new URL(baseURL);
  if (url.username || url.password || url.search || url.hash) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Enter a provider URL without credentials or query parameters',
    });
  }
  const endpoint = url.href.replace(/\/+$/, '');
  // Scope stored vectors to the endpoint so unrelated providers with the same model name never merge.
  const fingerprint = createHash('sha256').update(endpoint).digest('hex').slice(0, 24);
  return {
    apiKey,
    baseURL: endpoint,
    id: `custom:${url.hostname.slice(0, 48)}:${fingerprint}`,
    runtimeProvider: ModelProvider.OpenAI,
  };
};

const getProviderRuntime = async ({ apiKey, baseURL, runtimeProvider }: ProviderTarget) => {
  const { initModelRuntimeWithUserPayloadAsync } = await import('@/server/modules/ModelRuntime');
  return initModelRuntimeWithUserPayloadAsync(runtimeProvider, {
    ...(apiKey && { apiKey }),
    ...(baseURL && { baseURL }),
  });
};

export const fetchPublicLawEmbeddingModels = async (input: AdminPublicLawProviderInput) => {
  if (readPublicLawIngestConfig().mode !== 'manual') {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'The deployment controls model selection',
    });
  }
  const target = resolveManualProvider(input);
  try {
    const response: unknown = await withTimeout(
      async () => (await getProviderRuntime(target)).models(),
      PROVIDER_TIMEOUT_MS,
    );
    const ids = new Set<string>();
    for (const item of Array.isArray(response) ? response : []) {
      const model = fetchedModelSchema.safeParse(item);
      if (!model.success) continue;
      const { id, type } = model.data;
      const modelType =
        type ??
        (await getModelPropertyWithFallback<string>(
          id,
          'type',
          target.id,
          LOBE_DEFAULT_MODEL_LIST,
        ));
      if (modelType === 'embedding') ids.add(id);
      if (ids.size === 500) break;
    }
    return Array.from(ids).sort();
  } catch {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: 'Could not fetch models from this provider',
    });
  }
};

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

const storedEmbedding = (tx: Transaction, selection: FilesConfigItem, dimensions: number) =>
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
  tx: Transaction,
  selection: FilesConfigItem,
  dimensions: number | undefined,
  target: ProviderTarget,
  userId: string,
): Promise<AdminPublicLawIngestBatch> => {
  const candidates = await tx
    .select({ id: legalDocumentChunks.id, text: legalDocumentChunks.text })
    .from(legalDocumentChunks)
    .innerJoin(legalDocuments, eq(legalDocuments.id, legalDocumentChunks.documentId))
    .where(
      and(
        hasLegalText,
        dimensions ? notExists(storedEmbedding(tx, selection, dimensions)) : undefined,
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
        const runtime = await getProviderRuntime(target);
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
    await tx.insert(legalDocumentEmbeddings).values(embeddings).onConflictDoNothing();
  }

  if (!dimensions) return { dimensions: null, embedded: 0, stage: 'embedding', total: 0 };
  const [counts] = await tx
    .select({
      embedded: sql<number>`count(*) FILTER (WHERE ${exists(storedEmbedding(tx, selection, dimensions))})::int`,
      total: sql<number>`count(*)::int`,
    })
    .from(legalDocumentChunks)
    .innerJoin(legalDocuments, eq(legalDocuments.id, legalDocumentChunks.documentId))
    .where(hasLegalText);
  return { dimensions, stage: 'embedding', ...counts };
};

const requireManualCredentials = (credentials?: AdminPublicLawProviderCredentials) => {
  if (!credentials?.apiKey) {
    throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Enter the provider API key' });
  }
  return credentials;
};

export const ingestPublicLawBatch = async (
  db: LobeChatDatabase,
  userId: string,
  input: AdminPublicLawIngestInput,
): Promise<AdminPublicLawIngestBatch> => {
  const config = readPublicLawIngestConfig();
  const requested = config.mode === 'environment' ? config.selection : input.selection;
  if (!requested || config.mode === 'invalid') {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Select an embedding provider and model',
    });
  }
  const target =
    config.mode === 'environment'
      ? { id: requested.provider, runtimeProvider: requested.provider }
      : resolveManualProvider({
          ...requireManualCredentials(input.credentials),
          provider: requested.provider,
        });
  assertProvider(target.runtimeProvider);
  if (
    input.dimensions &&
    (requested.provider !== input.selection?.provider || requested.model !== input.selection.model)
  ) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'The embedding configuration changed',
    });
  }

  return db.transaction(async (tx) => {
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
    const preparedDocuments = await prepareMissingChunks(tx);
    return preparedDocuments
      ? { preparedDocuments, stage: 'preparing' }
      : processEmbeddingBatch(
          tx,
          { model: requested.model, provider: target.id },
          input.dimensions,
          target,
          userId,
        );
  });
};
