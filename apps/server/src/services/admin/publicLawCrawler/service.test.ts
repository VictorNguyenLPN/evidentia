// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { getTestDB } from '@lobechat/database/test-utils';
import type { ModelRuntime } from '@lobechat/model-runtime';
import { eq, inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import { LegalDocumentModel } from '@/database/models/legalDocument';
import { browseLegalDocuments } from '@/database/models/legalDocumentCatalogue';
import { getLegalIndexRevision } from '@/database/models/legalDocumentIndex';
import { searchLegalDocumentVectors } from '@/database/models/legalDocumentVectorSearch';
import {
  legalDocumentChunks,
  legalDocumentEmbeddings,
  legalDocumentImportBatches,
  legalDocumentIndexState,
  legalDocuments,
} from '@/database/schemas';

import {
  applyPublicLawImportBatch,
  discardPublicLawImportBatch,
  getPublicLawRevisionSyncStatus,
  previewPublicLawImport,
  PublicLawImportError,
  stagePublicLawImport,
} from './service';

const db = await getTestDB();
const readFixture = (name: string) =>
  JSON.parse(
    readFileSync(
      path.join(process.cwd(), 'public-document-crawler-handoff', 'fixtures', name),
      'utf8',
    ),
  ) as unknown;

const smokeFixture = readFixture('public-documents-smoke.json');
const revisionFixture = readFixture('public-documents-revision.json');
const trackedIds = [
  'evidentia-crawler-fixture-full',
  'evidentia-crawler-fixture-metadata',
  'vbpl-165913',
  'legacy-alias-row',
];
const selection = { model: 'mock-embed', provider: 'mock-provider' };

const makeRuntime =
  (impl: (input: string[]) => Promise<number[][]>): (() => Promise<ModelRuntime>) =>
  async () =>
    ({
      embeddings: async ({ input }: { input: string[] }) => impl(input),
    }) as unknown as ModelRuntime;

afterEach(async () => {
  await db.delete(legalDocumentImportBatches);
  await db.delete(legalDocuments).where(inArray(legalDocuments.id, trackedIds));
  await db.delete(legalDocumentIndexState);
});

describe('publicLawCrawler staging & publish lifecycle', () => {
  it('dry-runs and stages without mutating legal_documents, then applies, deduplicates, and revises in place', async () => {
    const preview = await previewPublicLawImport(db, smokeFixture);
    expect(preview.summary).toMatchObject({
      changedCount: 0,
      invalidCount: 0,
      newCount: 2,
      total: 2,
      unchangedCount: 0,
    });
    expect(await new LegalDocumentModel(db).findById(trackedIds[0])).toBeNull();

    const staged = await stagePublicLawImport(db, 'admin-1', smokeFixture);
    expect(staged.reused).toBe(false);
    expect(staged.batch.status).toBe('staged');
    expect(await new LegalDocumentModel(db).findById(trackedIds[0])).toBeNull();

    // Staging the same payload while open reuses the existing staged batch
    const stagedAgain = await stagePublicLawImport(db, 'admin-1', smokeFixture);
    expect(stagedAgain.reused).toBe(true);
    expect(stagedAgain.batch.id).toBe(staged.batch.id);

    const applied = await applyPublicLawImportBatch(db, 'admin-1', staged.batch.id, {
      prepareChunks: false,
    });
    expect(applied).toMatchObject({
      alreadyApplied: false,
      appliedCount: 2,
      changedCount: 0,
      newCount: 2,
    });

    // Applying the same batch again is idempotent
    const appliedAgain = await applyPublicLawImportBatch(db, 'admin-1', staged.batch.id);
    expect(appliedAgain.alreadyApplied).toBe(true);

    // Browse & read both full and metadata-only documents
    const catalogue = await browseLegalDocuments(db, {
      page: 1,
      pageSize: 10,
      q: 'FIXTURE-01',
      sort: 'issued-desc',
      status: '',
      type: '',
    });
    expect(catalogue.rows).toHaveLength(1);
    expect(catalogue.rows[0].id).toBe(trackedIds[0]);

    const metaDoc = await new LegalDocumentModel(db).findById(trackedIds[1]);
    expect(metaDoc?.body).toEqual({ preamble: [], sections: [] });

    // Re-staging smoke payload reports unchanged with zero new/changed items
    const rerunPreview = await previewPublicLawImport(db, smokeFixture);
    expect(rerunPreview.summary).toMatchObject({
      changedCount: 0,
      newCount: 0,
      unchangedCount: 2,
    });

    // Stage & apply revision fixture: preserves ID & records previousRevision; FIXTURE-02 stays intact
    const revStaged = await stagePublicLawImport(db, 'admin-1', revisionFixture);
    expect(revStaged.batch.summary).toMatchObject({
      changedCount: 1,
      newCount: 0,
      unchangedCount: 0,
    });
    expect(revStaged.batch.candidates[0].targetDocumentId).toBe(trackedIds[0]);
    expect(revStaged.batch.candidates[0].changedFields).toEqual(
      expect.arrayContaining(['title', 'body']),
    );

    const revApplied = await applyPublicLawImportBatch(db, 'admin-1', revStaged.batch.id, {
      prepareChunks: false,
    });
    expect(revApplied.changedCount).toBe(1);

    const updatedFull = await new LegalDocumentModel(db).findById(trackedIds[0]);
    expect(updatedFull?.title).toContain('(bản cập nhật)');
    expect(updatedFull?.body.sections[0].children[0].paragraphs[0]).toContain('đã cập nhật');
    expect(await new LegalDocumentModel(db).findById(trackedIds[1])).not.toBeNull();

    const [rawRow] = await db
      .select({ metadata: legalDocuments.metadata })
      .from(legalDocuments)
      .where(eq(legalDocuments.id, trackedIds[0]));
    expect(
      (
        (rawRow.metadata.legalImport as Record<string, unknown>).previousRevision as Record<
          string,
          unknown
        >
      ).sourceSha256,
    ).toHaveLength(64);
  });

  it('rejects invalid batches by default and allows explicit discard', async () => {
    const staged = await stagePublicLawImport(db, 'admin-1', {
      completed: true,
      documents: [
        {
          docContent: '<p>Điều 1. Hợp lệ</p>',
          docIdentity: '10/2025/QH15',
          docName: 'Valid Doc',
          sourceGuid: '10',
          vbplUrl: 'https://vbpl.vn/van-ban/chi-tiet/valid--10',
        },
        {
          docContent: '',
          docIdentity: '11/2025/QH15',
          docName: 'Invalid Host',
          sourceGuid: '11',
          vbplUrl: 'https://evil.example/invalid--11',
        },
      ],
      errors: [{ code: 'FETCH_ERROR', message: 'Simulated upstream error', url: null }],
      schemaVersion: 'vbvppl-crawler.export.v1',
    });

    await expect(applyPublicLawImportBatch(db, 'admin-1', staged.batch.id)).rejects.toThrowError(
      PublicLawImportError,
    );
    expect(await new LegalDocumentModel(db).findById('vbpl-10')).toBeNull();

    const discarded = await discardPublicLawImportBatch(db, 'admin-1', staged.batch.id, 'bad data');
    expect(discarded.status).toBe('discarded');
  });

  it('aborts apply on optimistic revision conflict without mutating the document', async () => {
    const initial = await stagePublicLawImport(db, 'admin-1', smokeFixture);
    await applyPublicLawImportBatch(db, 'admin-1', initial.batch.id, { prepareChunks: false });

    const stagedRevision = await stagePublicLawImport(db, 'admin-1', revisionFixture);

    // Concurrent update modifies the document directly before stagedRevision is applied
    await db
      .update(legalDocuments)
      .set({ title: 'Concurrent Edit Title' })
      .where(eq(legalDocuments.id, trackedIds[0]));

    await expect(
      applyPublicLawImportBatch(db, 'admin-1', stagedRevision.batch.id, { prepareChunks: false }),
    ).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });

    expect((await new LegalDocumentModel(db).findById(trackedIds[0]))?.title).toBe(
      'Concurrent Edit Title',
    );
  });

  it('keeps both reader and retrieval on v1 when publishEmbeddings fails, then switches atomically on retry', async () => {
    const initial = await stagePublicLawImport(db, 'admin-1', smokeFixture);
    const initialApplied = await applyPublicLawImportBatch(db, 'admin-1', initial.batch.id, {
      createRuntime: makeRuntime(async (inputs) => inputs.map(() => [0.5, 0.5, 0.5])),
      publishEmbeddings: true,
      selection,
    });
    expect(initialApplied.publishedIndexRevision).toBe(1);

    const revStaged = await stagePublicLawImport(db, 'admin-1', revisionFixture);

    // First attempt: embedding provider throws
    await expect(
      applyPublicLawImportBatch(db, 'admin-1', revStaged.batch.id, {
        createRuntime: makeRuntime(async () => {
          throw new Error('Upstream embedding outage');
        }),
        publishEmbeddings: true,
        selection,
      }),
    ).rejects.toMatchObject({ code: 'PUBLISH_FAILED' });

    // Reader STILL serves v1
    const readerAfterFailure = await new LegalDocumentModel(db).findById(trackedIds[0]);
    expect(readerAfterFailure?.title).toBe('Văn bản mẫu Evidentia có toàn văn');
    expect(readerAfterFailure?.body.sections[0].children[0].paragraphs[0]).toContain(
      'Dòng mẫu để kiểm tra',
    );

    // Retrieval STILL serves v1
    const searchV1 = await searchLegalDocumentVectors(db, selection, [0.5, 0.5, 0.5], 500);
    expect(searchV1.some((hit) => hit.excerpt.includes('Dòng mẫu để kiểm tra'))).toBe(true);
    expect(searchV1.some((hit) => hit.excerpt.includes('đã cập nhật'))).toBe(false);
    expect(await getLegalIndexRevision(db)).toBe(1);

    // Retry succeeds -> BOTH reader and retrieval switch atomically to v2
    const retryApplied = await applyPublicLawImportBatch(db, 'admin-1', revStaged.batch.id, {
      createRuntime: makeRuntime(async (inputs) => inputs.map(() => [0.8, 0.2, 0.1])),
      publishEmbeddings: true,
      selection,
    });
    expect(retryApplied.publishedIndexRevision).toBe(2);

    const searchV2 = await searchLegalDocumentVectors(db, selection, [0.8, 0.2, 0.1], 500);
    expect(searchV2.some((hit) => hit.excerpt.includes('đã cập nhật'))).toBe(true);
    expect(searchV2.some((hit) => hit.excerpt.includes('Dòng mẫu để kiểm tra'))).toBe(false);

    const readerAfterRetry = await new LegalDocumentModel(db).findById(trackedIds[0]);
    expect(readerAfterRetry?.title).toContain('(bản cập nhật)');
    expect(readerAfterRetry?.body.sections[0].children[0].paragraphs[0]).toContain('đã cập nhật');

    const syncStatus = await getPublicLawRevisionSyncStatus(db);
    expect(syncStatus.indexRevision).toBe(2);
    expect(syncStatus.pendingIndexDocuments).toBe(0);
    expect(syncStatus.indexedCurrentDocuments).toBe(1);
    expect(syncStatus.metadataOnlyDocuments).toBe(1);

    const chunks = await db
      .select({ id: legalDocumentChunks.id })
      .from(legalDocumentChunks)
      .where(eq(legalDocumentChunks.documentId, trackedIds[0]));
    const vectors = await db
      .select({ chunkId: legalDocumentEmbeddings.chunkId })
      .from(legalDocumentEmbeddings)
      .where(
        inArray(
          legalDocumentEmbeddings.chunkId,
          chunks.map((c) => c.id),
        ),
      );
    expect(vectors.length).toBe(chunks.length);
  });

  it('matches existing legacy rows by canonical vbpl ID without creating duplicate catalogue entries', async () => {
    await db.insert(legalDocuments).values({
      body: { preamble: [], sections: [] },
      id: 'legacy-alias-row',
      identity: '20/2023/QH15',
      metadata: {},
      sourceSha256: 'b'.repeat(64),
      sourceUrl: 'https://vbpl.vn/van-ban/chi-tiet/165913',
      title: 'Luật Giao dịch điện tử (cũ)',
      warningCount: 0,
    });

    const crawlerExport = JSON.parse(
      readFileSync(
        path.join(__dirname, '__fixtures__', 'vbpl-luat-20-2023-qh15.crawler-export.json'),
        'utf8',
      ),
    ) as unknown;

    const preview = await previewPublicLawImport(db, crawlerExport);
    expect(preview.candidates[0].action).toBe('changed');
    expect(preview.candidates[0].targetDocumentId).toBe('legacy-alias-row');
  });
});
