import type { FilesConfigItem } from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { withTimeout } from 'es-toolkit';
import { isAiModelVisible } from 'model-bank';
import { isEvidentiaModelProvider } from 'model-bank/modelProvider';

import { LegalDocumentModel } from '@/database/models/legalDocument';
import { isPublishedLegalChunk } from '@/database/models/legalDocumentIndex';
import {
  findLegalDocumentArticleChunks,
  searchLegalDocumentVectors,
} from '@/database/models/legalDocumentVectorSearch';
import { legalDocumentChunks, legalDocumentEmbeddings } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { knowledgeEnv } from '@/envs/knowledge';
import { parseFilesConfig } from '@/server/globalConfig/parseFilesConfig';
import { getManagedAiInfra } from '@/server/services/managedAi';
import type {
  AdminPublicLawEmbeddingProvider,
  AdminPublicLawIngestConfig,
} from '@/types/adminDatabase';

export const readPublicLawIngestMode = ():
  Exclude<AdminPublicLawIngestConfig, { mode: 'managed' }> | { mode: 'managed' } => {
  const raw = knowledgeEnv.DEFAULT_FILES_CONFIG?.trim();
  if (!raw) return { mode: 'managed' };
  try {
    const selection = parseFilesConfig(raw).embeddingModel;
    return selection ? { mode: 'environment', selection } : { mode: 'managed' };
  } catch {
    return { mode: 'invalid' };
  }
};

const getManagedEmbeddingProviders = async (
  db: LobeChatDatabase,
): Promise<AdminPublicLawEmbeddingProvider[]> => {
  const repo = await getManagedAiInfra(db);
  const [providers, models] = await Promise.all([
    repo.getUserEnabledProviderList(),
    repo.getEnabledModels(),
  ]);
  const embeddingsByProvider = Map.groupBy(
    models.filter((model) => model.type === 'embedding' && isAiModelVisible(model)),
    (model) => model.providerId,
  );
  return providers.filter(isEvidentiaModelProvider).flatMap(({ id, name }) => {
    const models = embeddingsByProvider.get(id);
    if (!models?.length) return [];
    return [
      {
        id,
        models: models.map((model) => ({ id: model.id, name: model.displayName || model.id })),
        name: name || id,
      },
    ];
  });
};

export const readPublicLawIngestConfig = async (
  db: LobeChatDatabase,
): Promise<AdminPublicLawIngestConfig> => {
  const config = readPublicLawIngestMode();
  return config.mode === 'managed'
    ? { mode: 'managed', providers: await getManagedEmbeddingProviders(db) }
    : config;
};

const matchesEmbeddingModel = (first: FilesConfigItem, second: FilesConfigItem) =>
  first.model === second.model && first.provider === second.provider;

const isConfigured = (config: AdminPublicLawIngestConfig, selection: FilesConfigItem) =>
  config.mode === 'environment'
    ? matchesEmbeddingModel(config.selection, selection)
    : config.mode === 'managed' &&
      config.providers.some(
        ({ id, models }) =>
          id === selection.provider && models.some(({ id }) => id === selection.model),
      );

const searchPublicLaw = async (
  db: LobeChatDatabase,
  userId: string,
  config: AdminPublicLawIngestConfig,
  selection: FilesConfigItem & { dimensions: number },
  query: string,
  {
    excerptLength,
    signal,
    timeout,
  }: { excerptLength: number; signal?: AbortSignal; timeout: number },
) => {
  const { initManagedProviderRuntime, initModelRuntimeWithUserPayloadAsync } =
    await import('@/server/modules/ModelRuntime');
  const deadline = AbortSignal.timeout(timeout);
  const searchSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
  let vector: number[] | undefined;
  try {
    vector = await withTimeout(async () => {
      const runtime =
        config.mode === 'environment'
          ? await initModelRuntimeWithUserPayloadAsync(selection.provider, {})
          : await initManagedProviderRuntime(db, userId, selection.provider);
      searchSignal.throwIfAborted();
      const vectors = await runtime.embeddings(
        { input: [query], model: selection.model },
        { signal: searchSignal, user: userId },
      );
      return vectors?.[0];
    }, timeout);
  } catch {
    signal?.throwIfAborted();
    throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Embedding query failed.' });
  }
  searchSignal.throwIfAborted();
  if (
    !vector ||
    vector.length !== selection.dimensions ||
    vector.some((value) => !Number.isFinite(value)) ||
    vector.every((value) => value === 0)
  ) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: 'Embedding query returned an incompatible vector.',
    });
  }

  return searchLegalDocumentVectors(db, selection, vector, excerptLength);
};

export const previewPublicLawSearch = async (
  db: LobeChatDatabase,
  userId: string,
  selection: FilesConfigItem,
  dimensions: number,
  query: string,
) => {
  const config = await readPublicLawIngestConfig(db);
  if (!isConfigured(config, selection))
    throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Embedding model unavailable.' });
  const [available] = await db
    .select({ id: legalDocumentChunks.id })
    .from(legalDocumentEmbeddings)
    .innerJoin(legalDocumentChunks, eq(legalDocumentChunks.id, legalDocumentEmbeddings.chunkId))
    .where(
      and(
        eq(legalDocumentEmbeddings.dimensions, dimensions),
        eq(legalDocumentEmbeddings.model, selection.model),
        eq(legalDocumentEmbeddings.provider, selection.provider),
        isPublishedLegalChunk(legalDocumentChunks.metadata),
      ),
    )
    .limit(1);
  if (!available) return [];

  const hits = await searchPublicLaw(db, userId, config, { ...selection, dimensions }, query, {
    excerptLength: 280,
    timeout: 20_000,
  });
  return hits.map(({ chunkId, documentId, excerpt, score, title }) => ({
    chunkId,
    documentId,
    excerpt,
    score,
    title,
  }));
};

const CHAT_EXCERPT_LENGTH = 1100;

const retrievePublicLawByVector = async (
  db: LobeChatDatabase,
  userId: string,
  query: string,
  signal: AbortSignal,
) => {
  const [config, { configurations }] = await Promise.all([
    readPublicLawIngestConfig(db),
    new LegalDocumentModel(db).getEmbeddingInventory(),
  ]);
  const selection = configurations
    .filter((item) => isConfigured(config, item))
    .sort((a, b) => b.documentCount - a.documentCount || b.vectorCount - a.vectorCount)[0];
  if (!selection) return;

  signal.throwIfAborted();
  return searchPublicLaw(db, userId, config, selection, query, {
    excerptLength: CHAT_EXCERPT_LENGTH,
    signal,
    timeout: 8000,
  });
};

export const retrievePublicLaw = async (
  db: LobeChatDatabase,
  userId: string,
  query: string,
  signal: AbortSignal,
) => {
  signal.throwIfAborted();
  const identities = new Set(query.toUpperCase().match(/\b\d+\/(?:\d{4}\/)?\p{L}[\p{L}\d-]*/gu));
  const articles = new Set(
    Array.from(
      query.toLowerCase().matchAll(/điều\s+(\d+\p{L}?)(?=[\s.,:;–—-]|$)/gu),
      (match) => match[1],
    ),
  );
  if (identities.size !== 1 || articles.size !== 1)
    return retrievePublicLawByVector(db, userId, query, signal);

  const identity = [...identities][0];
  const article = [...articles][0];
  const clauses = new Set(Array.from(query.matchAll(/khoản\s+(\d+)\b/giu), (match) => match[1]));
  const clause = clauses.size === 1 ? [...clauses][0] : undefined;
  const [exact] = await Promise.allSettled([
    findLegalDocumentArticleChunks(db, { article, clause, identity }, CHAT_EXCERPT_LENGTH),
  ]);
  signal.throwIfAborted();
  if (exact.status === 'fulfilled' && exact.value.length) return exact.value;

  const related = await retrievePublicLawByVector(db, userId, query, signal);
  if (exact.status === 'rejected' && !related?.length) throw exact.reason;
  return related;
};
