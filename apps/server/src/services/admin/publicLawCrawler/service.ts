import { randomUUID } from 'node:crypto';

import type { ModelRuntime } from '@lobechat/model-runtime';
import type {
  FilesConfigItem,
  LegalDocumentImportBatchPreview,
  LegalDocumentImportBatchRecord,
  LegalDocumentImportBatchStatus,
  LegalDocumentImportCandidateSummary,
  LegalDocumentRevisionSyncStatus,
} from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { chunk, withTimeout } from 'es-toolkit';
import { ModelProvider } from 'model-bank';

import {
  isPublishedLegalChunk,
  PUBLIC_LAW_INDEX_ID,
} from '@/database/models/legalDocumentIndex';
import {
  legalDocumentChunks,
  legalDocumentEmbeddings,
  legalDocumentImportBatches,
  legalDocumentImportCandidates,
  legalDocumentIndexState,
  legalDocuments,
} from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { insertInBatches } from '@/database/utils/batchInsert';
import { recordAdminEvent } from '@/server/services/admin/audit';
import { buildPublicLawChunks } from '@/server/services/admin/publicLawDocumentChunks';
import { preparePublicLawIndex } from '@/server/services/admin/publicLawIndex';
import { readPublicLawIngestConfig } from '@/server/services/publicLaw/search';

import {
  classifyCandidates,
  computeSemanticSha256,
  type ExistingLegalDocumentRow,
  parseImportInput,
  summarizeCandidates,
} from './normalize';
import { PublicLawImportError } from './types';

const INDEX_VERSION = '3';
const EMBEDDING_BATCH_SIZE = 128;
const MAX_VECTOR_DIMENSIONS = 16_000;
const PROVIDER_TIMEOUT_MS = 20_000;

const splitEmbeddingInput = (text: string) =>
  text.match(/[\s\S]{1,1800}(?:\s|$)|[\s\S]{1,1800}/gu) ?? [];

const toCandidateSummary = (
  row: typeof legalDocumentImportCandidates.$inferSelect,
): LegalDocumentImportCandidateSummary => ({
  action: row.action,
  changedFields: row.changedFields,
  errors: row.errors,
  expectedPreviousSha256: row.expectedPreviousSha256,
  identity: row.identity,
  position: row.position,
  semanticSha256: row.semanticSha256,
  sourceKey: row.sourceKey,
  sourceUrl: row.sourceUrl,
  targetDocumentId: row.targetDocumentId,
  title: row.title,
  warnings: row.warnings,
});

const loadExistingDocuments = async (
  db: Pick<LobeChatDatabase, 'select'>,
): Promise<ExistingLegalDocumentRow[]> =>
  db
    .select({
      body: legalDocuments.body,
      effectDate: legalDocuments.effectDate,
      effectStatus: legalDocuments.effectStatus,
      id: legalDocuments.id,
      identity: legalDocuments.identity,
      issueDate: legalDocuments.issueDate,
      metadata: legalDocuments.metadata,
      sourceSha256: legalDocuments.sourceSha256,
      sourceUrl: legalDocuments.sourceUrl,
      title: legalDocuments.title,
      warningCount: legalDocuments.warningCount,
    })
    .from(legalDocuments);

const loadBatchRecord = async (
  db: Pick<LobeChatDatabase, 'select'>,
  batchId: string,
): Promise<LegalDocumentImportBatchRecord | null> => {
  const [batch] = await db
    .select()
    .from(legalDocumentImportBatches)
    .where(eq(legalDocumentImportBatches.id, batchId));
  if (!batch) return null;
  const candidateRows = await db
    .select()
    .from(legalDocumentImportCandidates)
    .where(eq(legalDocumentImportCandidates.batchId, batchId))
    .orderBy(asc(legalDocumentImportCandidates.position));
  return {
    actorId: batch.actorId,
    appliedAt: batch.appliedAt,
    candidates: candidateRows.map(toCandidateSummary),
    crawlerErrors: batch.crawlerErrors,
    createdAt: batch.createdAt,
    errorMessage: batch.errorMessage,
    id: batch.id,
    payloadSha256: batch.payloadSha256,
    sourceKind: batch.sourceKind,
    sourceRef: batch.sourceRef,
    status: batch.status,
    summary: batch.summary,
    updatedAt: batch.updatedAt,
  };
};

export interface ImportParseOptions {
  allowedHosts?: string[];
  sourceRef?: string | null;
}

export const previewPublicLawImport = async (
  db: Pick<LobeChatDatabase, 'select'>,
  rawInput: unknown,
  options?: ImportParseOptions,
): Promise<LegalDocumentImportBatchPreview> => {
  const parsed = parseImportInput(rawInput, options);
  const existing = await loadExistingDocuments(db);
  const classified = classifyCandidates(parsed, existing);
  return {
    candidates: classified.map((c) => ({
      action: c.action,
      changedFields: c.changedFields,
      errors: c.errors,
      expectedPreviousSha256: c.expectedPreviousSha256,
      identity: c.identity,
      position: c.position,
      semanticSha256: c.semanticSha256,
      sourceKey: c.sourceKey,
      sourceUrl: c.sourceUrl,
      targetDocumentId: c.targetDocumentId,
      title: c.title,
      warnings: c.warnings,
    })),
    crawlerErrors: parsed.crawlerErrors,
    payloadSha256: parsed.payloadSha256,
    sourceKind: parsed.sourceKind,
    sourceRef: parsed.sourceRef,
    summary: summarizeCandidates(classified, parsed.crawlerErrors),
  };
};

export const stagePublicLawImport = async (
  db: LobeChatDatabase,
  actorId: string,
  rawInput: unknown,
  options?: ImportParseOptions,
): Promise<{ batch: LegalDocumentImportBatchRecord; reused: boolean }> => {
  const parsed = parseImportInput(rawInput, options);
  const batchId = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('evidentia:public-law-corpus-sync')::bigint)`,
    );
    const [existingBatch] = await tx
      .select({ id: legalDocumentImportBatches.id })
      .from(legalDocumentImportBatches)
      .where(
        and(
          eq(legalDocumentImportBatches.payloadSha256, parsed.payloadSha256),
          eq(legalDocumentImportBatches.status, 'staged'),
        ),
      );
    if (existingBatch) {
      return { id: existingBatch.id, reused: true };
    }

    const existingDocs = await loadExistingDocuments(tx);
    const classified = classifyCandidates(parsed, existingDocs);
    const summary = summarizeCandidates(classified, parsed.crawlerErrors);
    const newBatchId = `pli_${randomUUID().replaceAll('-', '')}`;

    await tx.insert(legalDocumentImportBatches).values({
      actorId,
      crawlerErrors: parsed.crawlerErrors,
      id: newBatchId,
      payloadSha256: parsed.payloadSha256,
      sourceKind: parsed.sourceKind,
      sourceRef: parsed.sourceRef,
      status: 'staged',
      summary,
    });

    await insertInBatches(
      classified.map((c) => ({
        action: c.action,
        batchId: newBatchId,
        changedFields: c.changedFields,
        errors: c.errors,
        expectedPreviousSha256: c.expectedPreviousSha256,
        id: `${newBatchId}:${c.position}`,
        identity: c.identity,
        normalizedDocument: c.normalizedDocument,
        position: c.position,
        semanticSha256: c.semanticSha256,
        sourceKey: c.sourceKey,
        sourceUrl: c.sourceUrl,
        targetDocumentId: c.targetDocumentId,
        title: c.title,
        warnings: c.warnings,
      })),
      (rows) => tx.insert(legalDocumentImportCandidates).values(rows),
    );

    await recordAdminEvent(tx, {
      action: 'publicLaw.corpus.staged',
      actorId,
      details: {
        changedCount: summary.changedCount,
        invalidCount: summary.invalidCount,
        newCount: summary.newCount,
        sourceKind: parsed.sourceKind,
        unchangedCount: summary.unchangedCount,
      },
      target: newBatchId,
    });

    return { id: newBatchId, reused: false };
  });

  const batch = await loadBatchRecord(db, batchId.id);
  if (!batch) {
    throw new PublicLawImportError('BATCH_NOT_FOUND', `Import batch ${batchId.id} not found.`);
  }
  return { batch, reused: batchId.reused };
};

export const listPublicLawImportBatches = async (
  db: Pick<LobeChatDatabase, 'select'>,
  input: { limit?: number; offset?: number; status?: LegalDocumentImportBatchStatus },
) => {
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const offset = Math.max(input.offset ?? 0, 0);
  const rows = await db
    .select()
    .from(legalDocumentImportBatches)
    .where(input.status ? eq(legalDocumentImportBatches.status, input.status) : undefined)
    .orderBy(desc(legalDocumentImportBatches.createdAt), desc(legalDocumentImportBatches.id))
    .limit(limit + 1)
    .offset(offset);
  return {
    hasMore: rows.length > limit,
    items: rows.slice(0, limit),
  };
};

export const getPublicLawImportBatch = async (
  db: Pick<LobeChatDatabase, 'select'>,
  batchId: string,
): Promise<LegalDocumentImportBatchRecord> => {
  const batch = await loadBatchRecord(db, batchId);
  if (!batch) {
    throw new PublicLawImportError('BATCH_NOT_FOUND', `Import batch ${batchId} not found.`);
  }
  return batch;
};

export const discardPublicLawImportBatch = async (
  db: LobeChatDatabase,
  actorId: string,
  batchId: string,
  reason?: string,
) =>
  db.transaction(async (tx) => {
    const [batch] = await tx
      .select()
      .from(legalDocumentImportBatches)
      .where(eq(legalDocumentImportBatches.id, batchId))
      .for('update');
    if (!batch) {
      throw new PublicLawImportError('BATCH_NOT_FOUND', `Import batch ${batchId} not found.`);
    }
    if (batch.status !== 'staged') {
      throw new PublicLawImportError(
        'BATCH_CONFLICT',
        `Cannot discard batch ${batchId} in status "${batch.status}".`,
      );
    }
    await tx
      .update(legalDocumentImportBatches)
      .set({ status: 'discarded' })
      .where(eq(legalDocumentImportBatches.id, batchId));
    await recordAdminEvent(tx, {
      action: 'publicLaw.corpus.discarded',
      actorId,
      reason: reason ?? null,
      target: batchId,
    });
    return { batchId, status: 'discarded' as const };
  });

export interface ApplyPublicLawImportOptions {
  allowPartial?: boolean;
  createRuntime?: () => Promise<ModelRuntime>;
  prepareChunks?: boolean;
  publishEmbeddings?: boolean;
  selection?: FilesConfigItem;
}

export interface ApplyPublicLawImportResult {
  alreadyApplied: boolean;
  appliedCount: number;
  batchId: string;
  changedCount: number;
  newCount: number;
  preparedDocuments: number;
  publishedIndexRevision: number | null;
  skippedCount: number;
}

interface PreparedChunkBundle {
  chunks: Array<{ index: number; metadata: Record<string, unknown>; text: string }>;
  documentId: string;
  embeddings: Array<{
    dimensions: number;
    embedding: number[];
    index: number;
    model: string;
    provider: string;
  }>;
}

const isEligibleBody = (body: { preamble: unknown[]; sections: unknown[] }) =>
  body.preamble.length > 0 || body.sections.length > 0;

const resolveEmbeddingSetup = async (
  db: LobeChatDatabase,
  actorId: string,
  options: ApplyPublicLawImportOptions,
) => {
  if (options.createRuntime && options.selection) {
    return { createRuntime: options.createRuntime, selection: options.selection };
  }
  const config = await readPublicLawIngestConfig(db);
  const selection = config.mode === 'environment' ? config.selection : options.selection;
  if (!selection || config.mode === 'invalid') {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Select an embedding provider and model to publish embeddings.',
    });
  }
  if (config.mode === 'managed') {
    const provider = config.providers.find(({ id }) => id === selection.provider);
    if (!provider?.models.some(({ id }) => id === selection.model)) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'The selected embedding provider or model is not enabled.',
      });
    }
  } else if (!Object.values<string>(ModelProvider).includes(selection.provider)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown server model provider.' });
  }
  const createRuntime =
    options.createRuntime ??
    (async () => {
      const { initManagedProviderRuntime, initModelRuntimeWithUserPayloadAsync } =
        await import('@/server/modules/ModelRuntime');
      return config.mode === 'managed'
        ? initManagedProviderRuntime(db, actorId, selection.provider)
        : initModelRuntimeWithUserPayloadAsync(selection.provider, {});
    });
  return { createRuntime, selection };
};

const embedPreparedChunks = async (
  db: LobeChatDatabase,
  actorId: string,
  selection: FilesConfigItem,
  createRuntime: () => Promise<ModelRuntime>,
  candidates: Array<{
    documentId: string;
    chunks: Array<{ index: number; metadata: Record<string, unknown>; text: string }>;
  }>,
): Promise<PreparedChunkBundle[]> => {
  if (!candidates.length) return [];

  // Reuse already-published vectors where (documentId, hierarchyPath, text) matches.
  const reusable = new Map<string, number[]>();
  const docIds = candidates.map((c) => c.documentId);
  const liveVectors = await db
    .select({
      documentId: legalDocumentChunks.documentId,
      embedding: legalDocumentEmbeddings.embedding,
      hierarchyPath: sql<unknown>`${legalDocumentChunks.metadata} #> '{legal,hierarchyPath}'`,
      text: legalDocumentChunks.text,
    })
    .from(legalDocumentEmbeddings)
    .innerJoin(legalDocumentChunks, eq(legalDocumentChunks.id, legalDocumentEmbeddings.chunkId))
    .where(
      and(
        inArray(legalDocumentChunks.documentId, docIds),
        isPublishedLegalChunk(legalDocumentChunks.metadata),
        eq(legalDocumentEmbeddings.provider, selection.provider),
        eq(legalDocumentEmbeddings.model, selection.model),
      ),
    );
  for (const row of liveVectors) {
    if (row.embedding.length && row.embedding.some((v) => v !== 0)) {
      reusable.set(
        JSON.stringify([row.documentId, row.hierarchyPath, row.text]),
        row.embedding,
      );
    }
  }

  const missing: Array<{
    docIndex: number;
    chunkIndex: number;
    parts: string[];
    path: string;
  }> = [];

  const bundles: PreparedChunkBundle[] = candidates.map((candidate, docIndex) => {
    const embeddings: PreparedChunkBundle['embeddings'] = [];
    candidate.chunks.forEach((c) => {
      const legalMeta = (c.metadata.legal ?? {}) as Record<string, unknown>;
      const hierarchyPath = Array.isArray(legalMeta.hierarchyPath)
        ? legalMeta.hierarchyPath.map(String)
        : [candidate.documentId];
      const reuseKey = JSON.stringify([candidate.documentId, hierarchyPath, c.text]);
      const cached = reusable.get(reuseKey);
      if (cached) {
        embeddings.push({
          dimensions: cached.length,
          embedding: cached,
          index: c.index,
          model: selection.model,
          provider: selection.provider,
        });
      } else {
        missing.push({
          chunkIndex: c.index,
          docIndex,
          parts: splitEmbeddingInput(c.text.trim()),
          path: hierarchyPath.join(' | '),
        });
      }
    });
    return { chunks: candidate.chunks, documentId: candidate.documentId, embeddings };
  });

  if (missing.length) {
    const inputs = missing.flatMap(({ parts, path }) => parts.map((part) => `${path}\n\n${part}`));
    const signal = AbortSignal.timeout(PROVIDER_TIMEOUT_MS);
    let vectors: number[][];
    let size: number | undefined;

    try {
      const result = await withTimeout(async () => {
        const runtime = await createRuntime();
        const collected: number[][] = [];
        let dim: number | undefined;
        for (const batchInput of chunk(inputs, EMBEDDING_BATCH_SIZE)) {
          const response = await runtime.embeddings(
            { input: batchInput, model: selection.model },
            { signal, user: actorId },
          );
          dim ??= response?.[0]?.length;
          if (
            !response ||
            response.length !== batchInput.length ||
            !dim ||
            dim > MAX_VECTOR_DIMENSIONS ||
            response.some(
              (vec) =>
                vec.length !== dim ||
                vec.some((v) => !Number.isFinite(v)) ||
                vec.every((v) => v === 0),
            )
          ) {
            throw new PublicLawImportError(
              'PUBLISH_FAILED',
              'Embedding provider returned invalid or incompatible vectors.',
            );
          }
          collected.push(...response);
        }
        return { dim, vectors: collected };
      }, PROVIDER_TIMEOUT_MS);
      size = result.dim;
      vectors = result.vectors;
    } catch (error) {
      if (error instanceof PublicLawImportError) throw error;
      throw new PublicLawImportError(
        'PUBLISH_FAILED',
        error instanceof Error ? error.message : 'Embedding request failed.',
      );
    }

    let offset = 0;
    for (const item of missing) {
      const partVectors = vectors.slice(offset, offset + item.parts.length);
      offset += item.parts.length;
      const totalLength = item.parts.reduce((acc, part) => acc + part.length, 0);
      const pooled =
        partVectors.length === 1
          ? partVectors[0]
          : partVectors[0].map((_, dimIdx) =>
              partVectors.reduce(
                (acc, vec, partIdx) => acc + vec[dimIdx] * (item.parts[partIdx].length / totalLength),
                0,
              ),
            );
      if (pooled.every((value) => value === 0)) {
        throw new PublicLawImportError(
          'PUBLISH_FAILED',
          'A legal provision returned a zero vector.',
        );
      }
      bundles[item.docIndex].embeddings.push({
        dimensions: size!,
        embedding: pooled,
        index: item.chunkIndex,
        model: selection.model,
        provider: selection.provider,
      });
    }
  }

  return bundles;
};

export const applyPublicLawImportBatch = async (
  db: LobeChatDatabase,
  actorId: string,
  batchId: string,
  options: ApplyPublicLawImportOptions = {},
): Promise<ApplyPublicLawImportResult> => {
  const [batch] = await db
    .select()
    .from(legalDocumentImportBatches)
    .where(eq(legalDocumentImportBatches.id, batchId));
  if (!batch) {
    throw new PublicLawImportError('BATCH_NOT_FOUND', `Import batch ${batchId} not found.`);
  }
  if (batch.status === 'applied') {
    return {
      alreadyApplied: true,
      appliedCount: 0,
      batchId,
      changedCount: batch.summary.changedCount,
      newCount: batch.summary.newCount,
      preparedDocuments: 0,
      publishedIndexRevision: null,
      skippedCount: batch.summary.total,
    };
  }
  if (batch.status !== 'staged') {
    throw new PublicLawImportError(
      'BATCH_CONFLICT',
      `Batch ${batchId} is in status "${batch.status}" and cannot be applied.`,
    );
  }
  if (batch.summary.invalidCount > 0 && !options.allowPartial) {
    throw new PublicLawImportError(
      'BATCH_HAS_INVALID_ITEMS',
      `Batch ${batchId} contains ${batch.summary.invalidCount} invalid item(s). Fix them or pass allowPartial=true.`,
    );
  }

  const candidateRows = await db
    .select()
    .from(legalDocumentImportCandidates)
    .where(eq(legalDocumentImportCandidates.batchId, batchId))
    .orderBy(asc(legalDocumentImportCandidates.position));

  const actionable = candidateRows.filter(
    (c) => (c.action === 'new' || c.action === 'changed') && c.normalizedDocument !== null,
  );

  // Pre-build chunks outside any write transaction to catch structural issues early.
  const preparedInputs = actionable
    .map((candidate) => {
      const doc = candidate.normalizedDocument!;
      const docId = candidate.targetDocumentId ?? doc.id;
      if (!isEligibleBody(doc.body)) return null;
      const legalMeta = (doc.metadata.legal ?? {}) as Record<string, unknown>;
      const chunks = buildPublicLawChunks({
        body: doc.body,
        paragraphProvenance: legalMeta.paragraphProvenance,
        sectionReferences: legalMeta.sectionReferences,
        title: doc.title,
      });
      if (!chunks.length) {
        throw new PublicLawImportError(
          'INVALID_IMPORT_PAYLOAD',
          `Document ${docId} has non-empty body structure but produced zero chunks.`,
        );
      }
      return { chunks, documentId: docId };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  let embeddedBundles: Map<string, PreparedChunkBundle> | null = null;
  if (options.publishEmbeddings && preparedInputs.length > 0) {
    try {
      const setup = await resolveEmbeddingSetup(db, actorId, options);
      const bundles = await embedPreparedChunks(
        db,
        actorId,
        setup.selection,
        setup.createRuntime,
        preparedInputs,
      );
      embeddedBundles = new Map(bundles.map((bundle) => [bundle.documentId, bundle]));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Embedding publish failed.';
      await db
        .update(legalDocumentImportBatches)
        .set({ errorMessage: message })
        .where(eq(legalDocumentImportBatches.id, batchId));
      throw error;
    }
  }

  const commitResult = await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('evidentia:public-law-corpus-sync')::bigint)`,
    );
    if (options.publishEmbeddings) {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext('evidentia:public-law-ingest')::bigint)`,
      );
    }

    const [lockedBatch] = await tx
      .select()
      .from(legalDocumentImportBatches)
      .where(eq(legalDocumentImportBatches.id, batchId))
      .for('update');
    if (!lockedBatch) {
      throw new PublicLawImportError('BATCH_NOT_FOUND', `Import batch ${batchId} not found.`);
    }
    if (lockedBatch.status === 'applied') {
      return {
        alreadyApplied: true,
        changedCount: 0,
        newCount: 0,
        publishedIndexRevision: null,
        skippedCount: candidateRows.length,
      };
    }
    if (lockedBatch.status !== 'staged') {
      throw new PublicLawImportError(
        'BATCH_CONFLICT',
        `Batch ${batchId} changed status to "${lockedBatch.status}".`,
      );
    }

    const commitTime = new Date(Math.floor(Date.now() / 1000) * 1000);
    let newCount = 0;
    let changedCount = 0;
    let skippedCount = candidateRows.length - actionable.length;
    const publishedRevisions: Array<{ documentId: string; revision: string }> = [];

    for (const candidate of actionable) {
      const doc = candidate.normalizedDocument!;
      const docId = candidate.targetDocumentId ?? doc.id;
      const [current] = await tx
        .select({
          body: legalDocuments.body,
          effectDate: legalDocuments.effectDate,
          effectStatus: legalDocuments.effectStatus,
          id: legalDocuments.id,
          identity: legalDocuments.identity,
          issueDate: legalDocuments.issueDate,
          metadata: legalDocuments.metadata,
          sourceSha256: legalDocuments.sourceSha256,
          sourceUrl: legalDocuments.sourceUrl,
          title: legalDocuments.title,
          updatedAt: legalDocuments.updatedAt,
          warningCount: legalDocuments.warningCount,
        })
        .from(legalDocuments)
        .where(eq(legalDocuments.id, docId))
        .for('update');

      if (current) {
        const currentSemantic = computeSemanticSha256(current);
        if (currentSemantic === candidate.semanticSha256) {
          skippedCount += 1;
          continue;
        }
        if (
          candidate.expectedPreviousSha256 !== null &&
          currentSemantic !== candidate.expectedPreviousSha256
        ) {
          throw new PublicLawImportError(
            'REVISION_CONFLICT',
            `Document ${docId} changed since batch ${batchId} was staged. Re-stage and preview again.`,
            { batchId, documentId: docId },
          );
        }

        const existingLegalImport =
          doc.metadata.legalImport && typeof doc.metadata.legalImport === 'object'
            ? (doc.metadata.legalImport as Record<string, unknown>)
            : {};
        const nextMetadata: Record<string, unknown> = {
          ...doc.metadata,
          legalImport: {
            ...existingLegalImport,
            appliedBatchId: batchId,
            previousRevision: {
              semanticSha256: currentSemantic,
              sourceSha256: current.sourceSha256,
              updatedAt: current.updatedAt.toISOString(),
            },
          },
        };

        const [updated] = await tx
          .update(legalDocuments)
          .set({
            body: doc.body,
            effectDate: doc.effectDate,
            effectStatus: doc.effectStatus,
            identity: doc.identity,
            issueDate: doc.issueDate,
            metadata: nextMetadata,
            sourceSha256: doc.sourceSha256,
            sourceUrl: doc.sourceUrl,
            title: doc.title,
            updatedAt: commitTime,
            warningCount: doc.warningCount,
          })
          .where(eq(legalDocuments.id, docId))
          .returning({
            revision: sql<string>`${INDEX_VERSION} || ':' || ${legalDocuments.sourceSha256} || ':' || extract(epoch FROM ${legalDocuments.updatedAt})::text`,
          });

        changedCount += 1;
        publishedRevisions.push({ documentId: docId, revision: updated.revision });
      } else {
        const existingLegalImport =
          doc.metadata.legalImport && typeof doc.metadata.legalImport === 'object'
            ? (doc.metadata.legalImport as Record<string, unknown>)
            : {};
        const [inserted] = await tx
          .insert(legalDocuments)
          .values({
            ...doc,
            id: docId,
            metadata: {
              ...doc.metadata,
              legalImport: {
                ...existingLegalImport,
                appliedBatchId: batchId,
              },
            },
            updatedAt: commitTime,
          })
          .returning({
            revision: sql<string>`${INDEX_VERSION} || ':' || ${legalDocuments.sourceSha256} || ':' || extract(epoch FROM ${legalDocuments.updatedAt})::text`,
          });
        newCount += 1;
        publishedRevisions.push({ documentId: docId, revision: inserted.revision });
      }
    }

    let publishedIndexRevision: number | null = null;
    if (embeddedBundles && publishedRevisions.length > 0) {
      let touchedAnyIndex = false;
      for (const { documentId, revision } of publishedRevisions) {
        const bundle = embeddedBundles.get(documentId);
        if (!bundle) continue;
        touchedAnyIndex = true;

        await tx
          .delete(legalDocumentChunks)
          .where(eq(legalDocumentChunks.documentId, documentId));

        const chunkRows = bundle.chunks.map(({ index, metadata, text }) => ({
          documentId,
          id: JSON.stringify(['public-law-section', documentId, revision, index]),
          index,
          metadata: {
            ...metadata,
            publicLawIndexRevision: revision,
          },
          text,
        }));
        await insertInBatches(chunkRows, (rows) =>
          tx.insert(legalDocumentChunks).values(rows),
        );

        const chunkIdByIndex = new Map(chunkRows.map((row) => [row.index, row.id]));
        const vectorRows = bundle.embeddings.map((item) => ({
          chunkId: chunkIdByIndex.get(item.index)!,
          embedding: item.embedding,
          model: item.model,
          provider: item.provider,
        }));
        await insertInBatches(vectorRows, (rows) =>
          tx.insert(legalDocumentEmbeddings).values(rows).onConflictDoNothing(),
        );
      }

      if (touchedAnyIndex) {
        const [indexState] = await tx
          .insert(legalDocumentIndexState)
          .values({ id: PUBLIC_LAW_INDEX_ID, revision: 1 })
          .onConflictDoUpdate({
            set: { revision: sql`${legalDocumentIndexState.revision} + 1` },
            target: legalDocumentIndexState.id,
          })
          .returning({ revision: legalDocumentIndexState.revision });
        publishedIndexRevision = indexState.revision;
      }
    }

    await tx
      .update(legalDocumentImportBatches)
      .set({
        appliedAt: commitTime,
        errorMessage: null,
        status: 'applied',
      })
      .where(eq(legalDocumentImportBatches.id, batchId));

    await recordAdminEvent(tx, {
      action: 'publicLaw.corpus.applied',
      actorId,
      details: {
        changedCount,
        newCount,
        publishEmbeddings: Boolean(options.publishEmbeddings),
        publishedIndexRevision,
        skippedCount,
      },
      target: batchId,
    });

    return {
      alreadyApplied: false,
      changedCount,
      newCount,
      publishedIndexRevision,
      skippedCount,
    };
  });

  let preparedDocuments = 0;
  if (
    !options.publishEmbeddings &&
    options.prepareChunks !== false &&
    commitResult.newCount + commitResult.changedCount > 0
  ) {
    while (true) {
      const prepared = await preparePublicLawIndex(db);
      preparedDocuments += prepared;
      if (!prepared) break;
    }
  }

  return {
    alreadyApplied: commitResult.alreadyApplied,
    appliedCount: commitResult.newCount + commitResult.changedCount,
    batchId,
    changedCount: commitResult.changedCount,
    newCount: commitResult.newCount,
    preparedDocuments,
    publishedIndexRevision: commitResult.publishedIndexRevision,
    skippedCount: commitResult.skippedCount,
  };
};

export const getPublicLawRevisionSyncStatus = async (
  db: Pick<LobeChatDatabase, 'execute' | 'select'>,
): Promise<LegalDocumentRevisionSyncStatus> => {
  const [state] = await db
    .select({ revision: legalDocumentIndexState.revision })
    .from(legalDocumentIndexState)
    .where(eq(legalDocumentIndexState.id, PUBLIC_LAW_INDEX_ID));

  const { rows } = await db.execute<{
    eligible: boolean;
    id: string;
    indexed: boolean;
  }>(sql`
    SELECT
      doc.id,
      (coalesce(jsonb_array_length(doc.body->'preamble'), 0) > 0
        OR coalesce(jsonb_array_length(doc.body->'sections'), 0) > 0) AS eligible,
      EXISTS (
        SELECT 1 FROM legal_document_chunks c
        WHERE c.document_id = doc.id
          AND ${isPublishedLegalChunk(sql`c.metadata`)}
          AND c.metadata->>'publicLawIndexRevision' = (
            ${INDEX_VERSION} || ':' || doc.source_sha256 || ':' || extract(epoch FROM doc.updated_at)::text
          )
      ) AS indexed
    FROM legal_documents doc
    ORDER BY doc.id
  `);

  const eligibleRows = rows.filter((row) => row.eligible);
  const pendingRows = eligibleRows.filter((row) => !row.indexed);

  return {
    eligibleDocuments: eligibleRows.length,
    indexedCurrentDocuments: eligibleRows.length - pendingRows.length,
    indexRevision: state?.revision ?? 0,
    metadataOnlyDocuments: rows.length - eligibleRows.length,
    pendingDocumentIds: pendingRows.map((row) => row.id),
    pendingIndexDocuments: pendingRows.length,
    totalDocuments: rows.length,
  };
};
