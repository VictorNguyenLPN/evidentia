import {
  type FilesConfigItem,
  PUBLIC_LAW_TOP_K,
  type PublicLawProcessingStep,
  type PublicLawSearchMode,
  type SharedLegalEmbeddingConfigurationStats,
} from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { withTimeout } from 'es-toolkit';
import { isAiModelVisible } from 'model-bank';
import { isEvidentiaModelProvider } from 'model-bank/modelProvider';

import { LegalDocumentModel } from '@/database/models/legalDocument';
import { getLegalIndexRevision, isPublishedLegalChunk } from '@/database/models/legalDocumentIndex';
import {
  findLegalDocumentArticleChunks,
  type LegalDocumentSearchHit,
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

import { logPublicLawFailure } from './diagnostics';
import { retrievePublicLawByKeyword } from './keywordSearch';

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
    pureCosine = false,
    signal,
    timeout,
    limit,
  }: {
    excerptLength: number;
    limit?: number;
    pureCosine?: boolean;
    signal?: AbortSignal;
    timeout: number;
  },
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
  } catch (error) {
    signal?.throwIfAborted();
    logPublicLawFailure('embedding', error);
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

  return searchLegalDocumentVectors(db, selection, vector, excerptLength, pureCosine, limit);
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
const HYBRID_MIN_CANDIDATES = 20;
const RRF_RANK_OFFSET = 60;
const EXACT_LOOKUP_TIMEOUT_MS = 3000;
const HYBRID_BRANCH_TIMEOUT_MS = 10_000;

const withRetrievalDeadline = async <T>(
  signal: AbortSignal,
  timeout: number,
  retrieve: (branchSignal: AbortSignal) => Promise<T>,
) => {
  signal.throwIfAborted();
  const branch = new AbortController();
  const branchSignal = AbortSignal.any([signal, branch.signal]);
  try {
    return await withTimeout(
      () =>
        new Promise<T>((resolve, reject) => {
          branchSignal.addEventListener('abort', () => reject(branchSignal.reason), { once: true });
          void retrieve(branchSignal).then(resolve, reject);
        }),
      timeout,
    );
  } finally {
    branch.abort();
  }
};
const pointList =
  /điểm\s+([a-zđ](?:(?:\s*,\s*(?:(?:và|hoặc)\s+)?|\s+(?:và|hoặc)\s+)[a-zđ])*)(?![\p{L}\p{N}])/giu;
const namedArticle =
  /điều\s+\d+\p{L}?\s+(?:(?:của|trong|theo|tại)\s+)?(\p{L}[^,?\n]*?)\s+(?:năm\s+)?([12]\d{3})(?![\p{L}\p{N}])/giu;

const coverageByDatabase = new WeakMap<
  LobeChatDatabase,
  { configurations: Promise<SharedLegalEmbeddingConfigurationStats[]>; revision: number }
>();

const readPublishedConfigurations = async (db: LobeChatDatabase) => {
  const revision = await getLegalIndexRevision(db);
  const cached = coverageByDatabase.get(db);
  if (cached?.revision === revision) return cached.configurations;
  const configurations = new LegalDocumentModel(db).getEmbeddingConfigurations().catch((error) => {
    if (coverageByDatabase.get(db)?.configurations === configurations) {
      coverageByDatabase.delete(db);
    }
    throw error;
  });
  coverageByDatabase.set(db, { configurations, revision });
  return configurations;
};

const retrievePublicLawByVector = async (
  db: LobeChatDatabase,
  userId: string,
  query: string,
  signal: AbortSignal,
  limit: number,
) => {
  const [config, configurations] = await Promise.all([
    readPublicLawIngestConfig(db),
    readPublishedConfigurations(db),
  ]);
  const selection = configurations
    .filter((item) => isConfigured(config, item))
    .sort((a, b) => b.documentCount - a.documentCount || b.vectorCount - a.vectorCount)[0];
  if (!selection) return;

  signal.throwIfAborted();
  return searchPublicLaw(db, userId, config, selection, query, {
    excerptLength: CHAT_EXCERPT_LENGTH,
    limit,
    pureCosine: true,
    signal,
    timeout: 8000,
  });
};

export const fusePublicLawRanks = (rankings: LegalDocumentSearchHit[][], limit: number) => {
  const fused = new Map<string, LegalDocumentSearchHit>();
  for (const ranking of rankings) {
    ranking.forEach((hit, index) => {
      const previous = fused.get(hit.chunkId);
      fused.set(hit.chunkId, {
        ...hit,
        score: (previous?.score ?? 0) + 1 / (RRF_RANK_OFFSET + index + 1),
      });
    });
  }
  return [...fused.values()].sort((a, b) => b.score - a.score).slice(0, limit);
};

type ReportStep = (step: PublicLawProcessingStep) => void;

const retrievalStatus = (hits: LegalDocumentSearchHit[] | undefined) =>
  hits === undefined ? 'unavailable' : hits.length ? 'found' : 'empty';

const reportRetrieval = (
  reportStep: ReportStep | undefined,
  kind: PublicLawProcessingStep['kind'],
  hits: LegalDocumentSearchHit[] | undefined,
) => {
  if (!reportStep) return;
  const documents = new Map<string, string>();
  for (const { documentId, title } of hits ?? []) {
    if (!documents.has(documentId)) documents.set(documentId, title);
  }
  reportStep({
    count: hits?.length,
    documents: documents.size
      ? Array.from(documents, ([documentId, title]) => ({ documentId, title }))
      : undefined,
    kind,
    status: retrievalStatus(hits),
  });
};

const runRetrievalStep = async (
  kind: PublicLawProcessingStep['kind'],
  retrieve: () => Promise<LegalDocumentSearchHit[] | undefined>,
  reportStep?: ReportStep,
) => {
  try {
    const hits = await retrieve();
    reportRetrieval(reportStep, kind, hits);
    return hits;
  } catch (error) {
    reportStep?.({ kind, status: 'failed' });
    throw error;
  }
};

const retrievePublicLawHybrid = async (
  db: LobeChatDatabase,
  userId: string,
  query: string,
  signal: AbortSignal,
  topK: number,
  reportStep?: ReportStep,
) => {
  const candidateLimit = Math.max(HYBRID_MIN_CANDIDATES, topK);
  const results = await Promise.allSettled([
    withRetrievalDeadline(signal, HYBRID_BRANCH_TIMEOUT_MS, (branchSignal) =>
      retrievePublicLawByVector(db, userId, query, branchSignal, candidateLimit),
    ),
    withRetrievalDeadline(signal, HYBRID_BRANCH_TIMEOUT_MS, (branchSignal) =>
      retrievePublicLawByKeyword(db, query, candidateLimit, CHAT_EXCERPT_LENGTH, branchSignal),
    ),
  ]);
  signal.throwIfAborted();
  const rankings = results.flatMap((result) =>
    result.status === 'fulfilled' && result.value ? [result.value] : [],
  );
  for (const [index, result] of results.entries()) {
    const kind = index === 0 ? 'dense' : 'bm25';
    if (result.status === 'fulfilled') reportRetrieval(reportStep, kind, result.value);
    else {
      reportStep?.({ kind, status: 'failed' });
      logPublicLawFailure(index === 0 ? 'dense' : 'keyword', result.reason);
    }
  }
  const failure = results.find(({ status }) => status === 'rejected');
  if (failure?.status === 'rejected' && !rankings.some((ranking) => ranking.length))
    throw failure.reason;
  const hits = fusePublicLawRanks(rankings, topK);
  reportRetrieval(reportStep, 'hybrid', hits);
  return hits;
};

export const retrievePublicLaw = async (
  db: LobeChatDatabase,
  userId: string,
  query: string,
  signal: AbortSignal,
  {
    mode = 'hybrid',
    reportStep,
    topK = PUBLIC_LAW_TOP_K.default,
  }: { mode?: PublicLawSearchMode; reportStep?: ReportStep; topK?: number } = {},
) => {
  signal.throwIfAborted();
  if (mode === 'dense')
    return runRetrievalStep(
      'dense',
      () => retrievePublicLawByVector(db, userId, query, signal, topK),
      reportStep,
    );
  if (mode === 'keyword')
    return runRetrievalStep(
      'bm25',
      () => retrievePublicLawByKeyword(db, query, topK, CHAT_EXCERPT_LENGTH, signal),
      reportStep,
    );

  const identities = new Set(query.toUpperCase().match(/\b\d+\/(?:\d{4}\/)?\p{L}[\p{L}\d-]*/gu));
  const articles = new Set(
    Array.from(
      query.toLowerCase().matchAll(/điều\s+(\d+\p{L}?)(?=[\s.,:;–—-]|$)/gu),
      (match) => match[1],
    ),
  );
  const hybrid = () => retrievePublicLawHybrid(db, userId, query, signal, topK, reportStep);
  if (identities.size > 1 || articles.size !== 1) return hybrid();

  const identity = [...identities][0];
  const [named, alternate] = identity ? [] : query.matchAll(namedArticle);
  const reference = identity
    ? { identity }
    : named && !alternate
      ? { title: named[1], year: named[2] }
      : undefined;
  if (!reference) return hybrid();

  const article = [...articles][0];
  const clauses = new Set(Array.from(query.matchAll(/khoản\s+(\d+)\b/giu), (match) => match[1]));
  if (clauses.size > 1) return hybrid();
  const clause = clauses.size === 1 ? [...clauses][0] : undefined;
  const points = [
    ...new Set(
      [...query.matchAll(pointList)].flatMap(
        ([, list]) => list.toLowerCase().match(/(?<!\p{L})[a-zđ](?!\p{L})/gu) ?? [],
      ),
    ),
  ];
  const [exact] = await Promise.allSettled([
    withRetrievalDeadline(signal, EXACT_LOOKUP_TIMEOUT_MS, () =>
      findLegalDocumentArticleChunks(
        db,
        { article, clause, ...reference, ...(points.length > 0 && { points }) },
        CHAT_EXCERPT_LENGTH,
        topK,
      ),
    ),
  ]);
  signal.throwIfAborted();
  if (exact.status === 'fulfilled') {
    reportRetrieval(reportStep, 'exact', exact.value);
    if (exact.value.length) return exact.value;
  } else {
    reportStep?.({ kind: 'exact', status: 'failed' });
    logPublicLawFailure('exact article', exact.reason);
  }
  const related = await hybrid();
  if (exact.status === 'rejected' && !related?.length) throw exact.reason;
  return related;
};
