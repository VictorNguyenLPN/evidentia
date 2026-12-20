// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import type { LegalSection } from '@lobechat/types';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { getLegalIndexRevision } from '@/database/models/legalDocumentIndex';
import { readLegalKeywordCorpus } from '@/database/models/legalDocumentKeywordSearch';
import {
  adminOperations,
  aiModels,
  aiProviders,
  legalDocumentChunks,
  legalDocumentEmbeddings,
  legalDocuments,
  users,
} from '@/database/schemas';
import { adminRouter } from '@/server/routers/lambda/admin';
import { retrievePublicLaw } from '@/server/services/publicLaw/search';

import { controlAdminOperation, queuePublicLawIngest, runNextAdminOperation } from './operations';
import {
  ingestPublicLawBatch,
  previewPublicLawSearch,
  readPublicLawIngestConfig,
} from './publicLawIngest';

const mocks = vi.hoisted(() => ({
  configuration: { value: undefined as string | undefined },
  embeddings: vi.fn(),
  environmentRuntime: vi.fn(),
  managedRuntime: vi.fn(),
}));
vi.mock('@/envs/knowledge', () => ({
  knowledgeEnv: {
    get DEFAULT_FILES_CONFIG() {
      return mocks.configuration.value;
    },
  },
}));
vi.mock('@/server/modules/ModelRuntime', () => ({
  initManagedProviderRuntime: mocks.managedRuntime,
  initModelRuntimeWithUserPayloadAsync: mocks.environmentRuntime,
}));
vi.mock('@/database/core/dbAdaptor', () => ({ getServerDB: async () => db }));
vi.mock('@/server/services/publicLaw/keywordSearch', () => ({
  retrievePublicLawByKeyword: async () => [],
}));

const db = await getTestDB();
const ids = ['ingest-new-law', 'ingest-existing-law', 'ingest-metadata'];
const adminId = 'public-law-ingest-admin';
const selection = { model: 'embedding-a', provider: 'ingest-primary' };
const alternate = { ...selection, provider: 'ingest-secondary' };
const deploymentSelection = { ...selection, provider: 'openai' };
const disabledProvider = 'ingest-disabled';
const personalProvider = 'ingest-personal';
const providerIds = [selection.provider, alternate.provider, disabledProvider, personalProvider];

const addLaw = async (
  id: string,
  preamble: string[],
  sections: LegalSection[] = [],
  metadata: Record<string, unknown> = {},
) =>
  db.insert(legalDocuments).values({
    body: { preamble, sections },
    id,
    identity: id,
    metadata,
    sourceSha256: 'a'.repeat(64),
    sourceUrl: 'https://example.test/legal-document',
    title: id,
    warningCount: 0,
  });

beforeAll(async () => {
  await db.insert(users).values({ id: adminId, role: 'admin' });
  await db.insert(aiProviders).values([
    { enabled: true, id: selection.provider, name: 'Primary embeddings', source: 'custom' },
    { enabled: true, id: alternate.provider, name: 'Secondary embeddings', source: 'custom' },
    { enabled: false, id: disabledProvider, source: 'custom' },
    { enabled: true, id: personalProvider, source: 'custom', userId: adminId },
  ]);
  await db.insert(aiModels).values([
    {
      displayName: 'Embedding A',
      enabled: true,
      id: selection.model,
      providerId: selection.provider,
      type: 'embedding',
    },
    { enabled: true, id: alternate.model, providerId: alternate.provider, type: 'embedding' },
    { enabled: false, id: 'disabled-embedding', providerId: selection.provider, type: 'embedding' },
    { enabled: true, id: 'chat-model', providerId: selection.provider, type: 'chat' },
    { enabled: true, id: selection.model, providerId: disabledProvider, type: 'embedding' },
    {
      enabled: true,
      id: selection.model,
      providerId: personalProvider,
      type: 'embedding',
      userId: adminId,
    },
  ]);
});

afterAll(async () => {
  await db.delete(aiModels).where(inArray(aiModels.providerId, providerIds));
  await db.delete(aiProviders).where(inArray(aiProviders.id, providerIds));
  await db.delete(users).where(eq(users.id, adminId));
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.configuration.value = undefined;
  mocks.environmentRuntime.mockResolvedValue({ embeddings: mocks.embeddings });
  mocks.managedRuntime.mockResolvedValue({ embeddings: mocks.embeddings });
  mocks.embeddings.mockImplementation(async ({ input }: { input: string[] }) =>
    input.map(() => [1, 2, 3]),
  );
});

afterEach(async () => {
  await db.delete(legalDocuments).where(inArray(legalDocuments.id, ids));
});

describe('Public Laws ingest', () => {
  it('rebuilds the existing index and keeps it searchable until the replacement is ready', async () => {
    const admin = adminRouter.createCaller({ adminSession: true, userId: adminId });
    await addLaw(
      ids[0],
      [],
      [{ children: [], heading: 'Điều 1', paragraphs: ['Điều khoản chuẩn hóa'] }],
    );
    await db.insert(legalDocumentChunks).values({
      documentId: ids[0],
      id: 'old-index',
      index: 0,
      metadata: {
        legal: { hierarchyPath: [ids[0], 'Điều 1'] },
        publicLawIndexRevision: '2:previous',
      },
      text: 'Điều khoản chuẩn hóa',
    });
    await db.insert(legalDocumentEmbeddings).values({
      ...selection,
      chunkId: 'old-index',
      embedding: [1, 2, 3],
    });

    const job = await admin.startPublicLawIngest({ selection });
    const revisionBeforePublish = await getLegalIndexRevision(db);
    try {
      await runNextAdminOperation(db);
      const [prepared] = await db
        .select()
        .from(adminOperations)
        .where(eq(adminOperations.id, job.id));
      expect(prepared).toMatchObject({ prepared: 1, state: 'running' });

      mocks.embeddings.mockImplementationOnce(async () => {
        expect(await getLegalIndexRevision(db)).toBe(revisionBeforePublish);
        expect(await readLegalKeywordCorpus(db)).toMatchObject([{ id: 'old-index' }]);
        throw new Error('Provider unavailable');
      });
      await runNextAdminOperation(db);
      const [failed] = await db
        .select()
        .from(adminOperations)
        .where(eq(adminOperations.id, job.id));
      expect(failed).toMatchObject({ errorCode: 'BAD_GATEWAY', state: 'failed' });
      expect(await getLegalIndexRevision(db)).toBe(revisionBeforePublish);
      await expect(previewPublicLawSearch(db, adminId, selection, 3, 'Tra cứu')).resolves.toEqual([
        expect.objectContaining({ chunkId: 'old-index' }),
      ]);

      await admin.controlOperation({ action: 'resume', id: job.id });
      await runNextAdminOperation(db);
      expect(mocks.embeddings).toHaveBeenLastCalledWith(
        { input: [`${ids[0]} | Điều 1\n\nĐiều khoản chuẩn hóa`], model: selection.model },
        expect.anything(),
      );
      const [done] = await db.select().from(adminOperations).where(eq(adminOperations.id, job.id));
      expect(done).toMatchObject({ embedded: 1, prepared: 1, state: 'done', total: 1 });
      expect(await getLegalIndexRevision(db)).toBe(revisionBeforePublish + 1);
      expect(await db.select().from(legalDocumentChunks)).toMatchObject([
        { text: 'Điều khoản chuẩn hóa' },
      ]);
      await expect(previewPublicLawSearch(db, adminId, selection, 3, 'Tra cứu')).resolves.toEqual([
        expect.objectContaining({ excerpt: 'Điều khoản chuẩn hóa' }),
      ]);

      mocks.embeddings.mockClear();
      await expect(ingestPublicLawBatch(db, adminId, { selection })).resolves.toMatchObject({
        embedded: 1,
        stage: 'embedding',
        total: 1,
      });
      expect(mocks.embeddings).not.toHaveBeenCalled();
    } finally {
      await db.delete(adminOperations).where(eq(adminOperations.id, job.id));
    }
  });

  it('persists progress across pause and resume and retrieves within the chosen configuration', async () => {
    await addLaw(ids[0], ['Original public source']);
    const job = await queuePublicLawIngest(db, adminId, { selection });
    try {
      await expect(
        queuePublicLawIngest(db, adminId, { selection: alternate }),
      ).rejects.toMatchObject({
        code: 'CONFLICT',
      });
      await runNextAdminOperation(db);
      await controlAdminOperation(db, adminId, job.id, 'pause');
      await expect(runNextAdminOperation(db)).resolves.toBe(false);
      expect(mocks.embeddings).not.toHaveBeenCalled();

      await controlAdminOperation(db, adminId, job.id, 'resume');
      await runNextAdminOperation(db);
      const [saved] = await db.select().from(adminOperations).where(eq(adminOperations.id, job.id));
      expect(saved).toMatchObject({ dimensions: 3, embedded: 1, prepared: 1, state: 'done' });
      await expect(
        previewPublicLawSearch(db, adminId, selection, 3, 'Sample search'),
      ).resolves.toEqual([
        expect.objectContaining({ documentId: ids[0], excerpt: 'Original public source' }),
      ]);
      await expect(
        previewPublicLawSearch(db, adminId, alternate, 3, 'Sample search'),
      ).resolves.toEqual([]);
    } finally {
      await db.delete(adminOperations).where(eq(adminOperations.id, job.id));
    }
  });
  it('uses only an explicit provider/model pair from the deployment', async () => {
    mocks.configuration.value = 'query_mode=full_text';
    await expect(readPublicLawIngestConfig(db)).resolves.toMatchObject({ mode: 'managed' });
    mocks.configuration.value = 'embedding_model=openai/vendor/embedding-a,query_mode=full_text';
    await expect(readPublicLawIngestConfig(db)).resolves.toEqual({
      mode: 'environment',
      selection: { model: 'vendor/embedding-a', provider: 'openai' },
    });
    mocks.configuration.value = 'embedding_model=openai';
    await expect(readPublicLawIngestConfig(db)).resolves.toEqual({ mode: 'invalid' });
  });

  it('uses the indexed compatible configuration for chat without a model selection', async () => {
    await addLaw(ids[0], ['Điều khoản trong kho công khai']);
    await ingestPublicLawBatch(db, adminId, { selection });
    await ingestPublicLawBatch(db, adminId, { selection });
    mocks.embeddings.mockClear();

    await expect(
      retrievePublicLaw(db, adminId, 'Điều khoản', new AbortController().signal),
    ).resolves.toEqual([
      expect.objectContaining({ documentId: ids[0], excerpt: 'Điều khoản trong kho công khai' }),
    ]);
    expect(mocks.embeddings).toHaveBeenCalledExactlyOnceWith(
      { input: ['Điều khoản'], model: selection.model },
      expect.anything(),
    );
  });

  it('uses only cosine ranking even when the question identifies an exact provision', async () => {
    const identity = '100/2015/QH13';
    const query = `Điều 2 của ${identity}`;
    await addLaw(ids[0], []);
    await db.update(legalDocuments).set({ identity }).where(eq(legalDocuments.id, ids[0]));
    await db.insert(legalDocumentChunks).values(
      ['Điều 1', 'Điều 2'].map((heading, index) => ({
        documentId: ids[0],
        id: `cosine-lookup-${index}`,
        index,
        metadata: { legal: { hierarchyPath: [identity, heading] } },
        text: heading,
      })),
    );
    await db.insert(legalDocumentEmbeddings).values([
      { ...selection, chunkId: 'cosine-lookup-0', embedding: [1, 0, 0] },
      { ...selection, chunkId: 'cosine-lookup-1', embedding: [0, 1, 0] },
    ]);
    mocks.embeddings.mockResolvedValue([[1, 0, 0]]);
    const signal = new AbortController().signal;

    await expect(retrievePublicLaw(db, adminId, query, signal)).resolves.toMatchObject([
      { excerpt: 'Điều 2' },
    ]);
    expect(mocks.embeddings).not.toHaveBeenCalled();

    await expect(
      retrievePublicLaw(db, adminId, query, signal, { mode: 'dense' }),
    ).resolves.toMatchObject([
      { excerpt: 'Điều 1', score: 1 },
      { excerpt: 'Điều 2', score: 0 },
    ]);
    expect(mocks.embeddings).toHaveBeenCalledOnce();
  });

  it('lists enabled embedding models from managed providers without exposing their configuration', async () => {
    const config = await readPublicLawIngestConfig(db);
    expect(config.mode).toBe('managed');
    if (config.mode !== 'managed') throw new Error('Expected managed provider catalog');
    expect(config.providers.filter(({ id }) => providerIds.includes(id))).toEqual(
      expect.arrayContaining([
        {
          id: selection.provider,
          models: [{ id: selection.model, name: 'Embedding A' }],
          name: 'Primary embeddings',
        },
        {
          id: alternate.provider,
          models: [{ id: alternate.model, name: alternate.model }],
          name: 'Secondary embeddings',
        },
      ]),
    );
    expect(
      config.providers.some(({ id }) => id === personalProvider || id === disabledProvider),
    ).toBe(false);
    expect(mocks.managedRuntime).not.toHaveBeenCalled();
  });

  it('uses the exact saved provider selected for the same model ID and stores its vectors separately', async () => {
    await addLaw(ids[0], ['Test source']);
    await ingestPublicLawBatch(db, adminId, { selection: alternate });
    for (const selected of [alternate, selection]) {
      await expect(
        ingestPublicLawBatch(db, adminId, { selection: selected }),
      ).resolves.toMatchObject({
        embedded: 1,
        stage: 'embedding',
      });
    }
    expect(
      mocks.managedRuntime.mock.calls.map(([, userId, provider]) => ({ provider, userId })),
    ).toEqual([
      { provider: alternate.provider, userId: adminId },
      { provider: selection.provider, userId: adminId },
    ]);
    const rows = await db.select().from(legalDocumentEmbeddings);
    expect(rows.map(({ provider }) => provider).sort()).toEqual([
      selection.provider,
      alternate.provider,
    ]);
  });

  it('reuses identical embedding input but rebuilds when only its heading changes', async () => {
    await addLaw(
      ids[0],
      ['Lời dẫn giữ nguyên'],
      [{ children: [], heading: 'Điều 1. Cũ', paragraphs: ['Điều khoản giữ nguyên'] }],
    );
    await ingestPublicLawBatch(db, adminId, { selection });
    await ingestPublicLawBatch(db, adminId, { selection });
    await expect(
      ingestPublicLawBatch(db, adminId, { dimensions: 3, selection }),
    ).resolves.toMatchObject({
      embedded: 2,
      total: 2,
    });

    await db
      .update(legalDocuments)
      .set({
        body: {
          preamble: ['Lời dẫn giữ nguyên'],
          sections: [
            { children: [], heading: 'Điều 1. Mới', paragraphs: ['Điều khoản giữ nguyên'] },
          ],
        },
        updatedAt: new Date('2030-01-01T00:00:00Z'),
      })
      .where(eq(legalDocuments.id, ids[0]));
    mocks.embeddings.mockClear();

    await expect(ingestPublicLawBatch(db, adminId, { selection })).resolves.toMatchObject({
      preparedDocuments: 1,
      stage: 'preparing',
    });
    await expect(ingestPublicLawBatch(db, adminId, { selection })).resolves.toMatchObject({
      embedded: 2,
      stage: 'embedding',
      total: 2,
    });
    expect(mocks.embeddings).toHaveBeenCalledExactlyOnceWith(
      { input: [`${ids[0]} | Điều 1. Mới\n\nĐiều khoản giữ nguyên`], model: selection.model },
      expect.anything(),
    );
  });

  it('prepares missing chunks and resumes embedding the configured model without duplicating vectors', async () => {
    const paragraph = 'Điều khoản kiểm thử. '.repeat(125).trim();
    await addLaw(ids[0], [paragraph]);
    await addLaw(ids[1], ['Original source']);
    await addLaw(ids[2], []);
    await db.insert(legalDocumentChunks).values({
      documentId: ids[1],
      id: 'existing-ingest-source',
      index: 0,
      metadata: {},
      text: 'Original source',
    });
    mocks.configuration.value = 'embedding_model=openai/embedding-a';
    await expect(
      ingestPublicLawBatch(db, adminId, {
        selection: { model: 'another-model', provider: 'ollama' },
      }),
    ).resolves.toEqual({ preparedDocuments: 2, stage: 'preparing' });
    expect(mocks.embeddings).not.toHaveBeenCalled();

    const newChunks = await db
      .select()
      .from(legalDocumentChunks)
      .where(eq(legalDocumentChunks.documentId, ids[0]))
      .orderBy(legalDocumentChunks.index);
    expect(newChunks.map((chunk) => chunk.text)).toEqual([paragraph]);
    const total = newChunks.length + 1;
    await expect(
      ingestPublicLawBatch(db, adminId, {
        selection: { model: 'another-model', provider: 'ollama' },
      }),
    ).resolves.toEqual({ dimensions: 3, embedded: 1, stage: 'embedding', total });
    expect(mocks.environmentRuntime).toHaveBeenCalledWith('openai', {});
    expect(mocks.managedRuntime).not.toHaveBeenCalled();
    expect(mocks.embeddings.mock.calls[0][0].model).toBe(selection.model);

    const continuation = { dimensions: 3, selection: deploymentSelection };
    await expect(ingestPublicLawBatch(db, adminId, continuation)).resolves.toEqual({
      dimensions: 3,
      embedded: total,
      stage: 'embedding',
      total,
    });
    await expect(ingestPublicLawBatch(db, adminId, continuation)).resolves.toEqual({
      dimensions: 3,
      embedded: total,
      stage: 'embedding',
      total,
    });
    expect(mocks.embeddings).toHaveBeenCalledTimes(2);
    expect(await db.select().from(legalDocumentEmbeddings)).toHaveLength(total);
  });

  it('derives legal chunks from the document tree when the admin ingests it', async () => {
    await addLaw(
      ids[0],
      ['Lời mở đầu'],
      [
        {
          children: [
            {
              children: [
                {
                  children: [{ children: [], heading: 'Điểm a', paragraphs: ['Nội dung điểm a'] }],
                  heading: 'Khoản 1',
                  paragraphs: ['Lời dẫn khoản 1'],
                },
                {
                  children: [],
                  heading: 'Khoản 2',
                  paragraphs: ['Nội dung khoản 2', 'Đoạn tiếp theo'],
                },
              ],
              heading: 'Điều 1. Phạm vi',
              paragraphs: [],
            },
            { children: [], heading: 'Điều 2. Hiệu lực', paragraphs: ['Nội dung điều 2'] },
          ],
          heading: 'Chương I',
          paragraphs: [],
        },
      ],
      {
        legal: {
          sectionReferences: {
            '[0,0,0,0]': {
              provisionIds: ['provision-a'],
              versionRefs: [{ eventKey: 'amendment-a' }],
            },
          },
        },
      },
    );

    expect(await db.select().from(legalDocumentChunks)).toEqual([]);
    await expect(ingestPublicLawBatch(db, adminId, { selection })).resolves.toEqual({
      preparedDocuments: 1,
      stage: 'preparing',
    });

    const chunks = await db
      .select()
      .from(legalDocumentChunks)
      .where(eq(legalDocumentChunks.documentId, ids[0]))
      .orderBy(legalDocumentChunks.index);
    expect(
      chunks.map(({ metadata, text }) => ({ metadata: { legal: metadata.legal }, text })),
    ).toEqual([
      {
        metadata: { legal: { hierarchyPath: [ids[0]], nodeType: 'document' } },
        text: 'Lời mở đầu',
      },
      {
        metadata: {
          legal: {
            hierarchyPath: [ids[0], 'Chương I', 'Điều 1. Phạm vi', 'Khoản 1'],
            nodeType: 'clause',
          },
        },
        text: 'Lời dẫn khoản 1',
      },
      {
        metadata: {
          legal: {
            hierarchyPath: [ids[0], 'Chương I', 'Điều 1. Phạm vi', 'Khoản 1', 'Điểm a'],
            nodeType: 'point',
            provisionId: 'provision-a',
            provisionIds: ['provision-a'],
            versionRefs: [{ eventKey: 'amendment-a' }],
          },
        },
        text: 'Nội dung điểm a',
      },
      {
        metadata: {
          legal: {
            hierarchyPath: [ids[0], 'Chương I', 'Điều 1. Phạm vi', 'Khoản 2'],
            nodeType: 'clause',
          },
        },
        text: 'Nội dung khoản 2\n\nĐoạn tiếp theo',
      },
      {
        metadata: {
          legal: { hierarchyPath: [ids[0], 'Chương I', 'Điều 2. Hiệu lực'], nodeType: 'article' },
        },
        text: 'Nội dung điều 2',
      },
    ]);
  });

  it('keeps separate source paragraphs and their provision references after conversion', async () => {
    await addLaw(ids[0], [], [{ children: [], heading: 'Điều 1', paragraphs: ['Một', 'Hai'] }], {
      legal: {
        paragraphProvenance: {
          '[0]': [
            { node_type: 'article', provision_id: 'first' },
            {
              chunk_id: 'source-two',
              hierarchy_path: [ids[0], 'Điều 1'],
              node_type: 'article',
              provision_id: 'second',
            },
          ],
        },
        sectionReferences: {
          '[0]': {
            provisionIds: ['first', 'second'],
            versionRefs: [{ eventKey: 'amendment', sourceJsonPath: '$[0].chunks[1].versions[0]' }],
          },
        },
      },
    });

    await ingestPublicLawBatch(db, adminId, { selection });
    const rows = await db.select().from(legalDocumentChunks).orderBy(legalDocumentChunks.index);
    expect(rows).toMatchObject([
      { metadata: { legal: { provisionId: 'first', versionRefs: [] } }, text: 'Một' },
      {
        metadata: {
          legal: {
            hierarchyPath: [ids[0], 'Điều 1'],
            provisionId: 'second',
            sourceChunkId: 'source-two',
            versionRefs: [{ eventKey: 'amendment' }],
          },
        },
        text: 'Hai',
      },
    ]);
  });

  it('requires an enabled managed embedding model and rejects incompatible vector sizes', async () => {
    await expect(ingestPublicLawBatch(db, adminId, {})).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
    });
    for (const invalidSelection of [
      { ...selection, model: 'disabled-embedding' },
      { ...selection, model: 'chat-model' },
      { ...selection, provider: disabledProvider },
      { ...selection, provider: personalProvider },
    ]) {
      await expect(
        ingestPublicLawBatch(db, adminId, { selection: invalidSelection }),
      ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    }
    expect(mocks.managedRuntime).not.toHaveBeenCalled();
    await addLaw(ids[0], ['Test source']);
    await expect(ingestPublicLawBatch(db, adminId, { selection })).resolves.toMatchObject({
      stage: 'preparing',
    });
    await expect(
      ingestPublicLawBatch(db, adminId, { dimensions: 2, selection }),
    ).rejects.toMatchObject({
      code: 'BAD_GATEWAY',
    });
    expect(await db.select().from(legalDocumentEmbeddings)).toHaveLength(0);
    await expect(ingestPublicLawBatch(db, adminId, { selection })).resolves.toMatchObject({
      dimensions: 3,
      embedded: 1,
      stage: 'embedding',
      total: 1,
    });
  });

  it('embeds all of an oversized source chunk and stores one vector for that chunk', async () => {
    const text = 'Điều khoản hiện có. '.repeat(125).trim();
    await addLaw(ids[1], [text]);
    await db.insert(legalDocumentChunks).values({
      documentId: ids[1],
      id: 'oversized-ingest-source',
      index: 0,
      metadata: {},
      text,
    });
    mocks.embeddings.mockImplementation(async ({ input }: { input: string[] }) =>
      input.map((_, index) => [index + 1, 2, 3]),
    );

    await ingestPublicLawBatch(db, adminId, { selection });
    await expect(ingestPublicLawBatch(db, adminId, { selection })).resolves.toEqual({
      dimensions: 3,
      embedded: 1,
      stage: 'embedding',
      total: 1,
    });
    const [inputs] = mocks.embeddings.mock.calls.map(([payload]) => payload.input as string[]);
    const prefix = `${ids[1]}\n\n`;
    expect(inputs.every((input) => input.startsWith(prefix))).toBe(true);
    const parts = inputs.map((input) => input.slice(prefix.length));
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join('')).toBe(text);
    const [embedding] = await db.select().from(legalDocumentEmbeddings);
    expect(await db.select().from(legalDocumentChunks)).toMatchObject([
      { id: embedding.chunkId, text },
    ]);
    expect(embedding.embedding[0]).toBeCloseTo(
      parts.reduce((sum, part, index) => sum + (index + 1) * part.length, 0) / text.length,
    );
  });
});
