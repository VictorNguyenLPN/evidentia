// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import { eq, inArray } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER } from '@/const/admin';
import { legalDocumentChunks, legalDocumentEmbeddings, legalDocuments } from '@/database/schemas';

import {
  fetchPublicLawEmbeddingModels,
  ingestPublicLawBatch,
  readPublicLawIngestConfig,
} from './publicLawIngest';

const mocks = vi.hoisted(() => ({
  configuration: { value: undefined as string | undefined },
  embeddings: vi.fn(),
  runtime: vi.fn(),
  models: vi.fn(),
}));
vi.mock('@/envs/knowledge', () => ({
  knowledgeEnv: {
    get DEFAULT_FILES_CONFIG() {
      return mocks.configuration.value;
    },
  },
}));
vi.mock('@/server/modules/ModelRuntime', () => ({
  initModelRuntimeWithUserPayloadAsync: mocks.runtime,
}));

const db = await getTestDB();
const ids = ['ingest-new-law', 'ingest-existing-law', 'ingest-metadata'];
const selection = { model: 'embedding-a', provider: 'openai' };
const credentials = { apiKey: 'local-test-only' };
const providerInput = { ...credentials, provider: selection.provider };

const addLaw = async (id: string, preamble: string[]) =>
  db.insert(legalDocuments).values({
    body: { preamble, sections: [] },
    id,
    identity: id,
    metadata: {},
    sourceSha256: 'a'.repeat(64),
    sourceUrl: 'https://example.test/legal-document',
    title: id,
    warningCount: 0,
  });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.configuration.value = undefined;
  mocks.runtime.mockResolvedValue({ embeddings: mocks.embeddings, models: mocks.models });
  mocks.embeddings.mockImplementation(async ({ input }: { input: string[] }) =>
    input.map(() => [1, 2, 3]),
  );
});

afterEach(async () => {
  await db.delete(legalDocuments).where(inArray(legalDocuments.id, ids));
});

describe('Public Laws ingest', () => {
  it('uses only an explicit provider/model pair from the deployment', () => {
    expect(readPublicLawIngestConfig()).toMatchObject({
      mode: 'manual',
      providers: expect.arrayContaining([{ id: 'openai', name: 'OpenAI' }]),
    });
    mocks.configuration.value = 'query_mode=full_text';
    expect(readPublicLawIngestConfig()).toMatchObject({ mode: 'manual' });
    mocks.configuration.value = 'embedding_model=openai/vendor/embedding-a,query_mode=full_text';
    expect(readPublicLawIngestConfig()).toEqual({
      mode: 'environment',
      selection: { model: 'vendor/embedding-a', provider: 'openai' },
    });
    mocks.configuration.value = 'embedding_model=openai';
    expect(readPublicLawIngestConfig()).toEqual({ mode: 'invalid' });
  });

  it('lists only embedding models and sends the key to the selected provider', async () => {
    mocks.models.mockResolvedValue([
      { id: 'b-embedding', type: 'embedding' },
      { id: 'chat-only', type: 'chat' },
      { id: 'a-unknown' },
      { id: 'text-embedding-3-small' },
      { id: 'b-embedding', type: 'embedding' },
    ]);
    await expect(fetchPublicLawEmbeddingModels(providerInput)).resolves.toEqual([
      'b-embedding',
      'text-embedding-3-small',
    ]);
    expect(mocks.runtime).toHaveBeenCalledWith('openai', credentials);
    expect(mocks.models).toHaveBeenCalledOnce();

    mocks.configuration.value = 'embedding_model=openai/embedding-a';
    await expect(fetchPublicLawEmbeddingModels(providerInput)).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
    });
    expect(mocks.models).toHaveBeenCalledOnce();
  });

  it('uses the guarded OpenAI-compatible runtime for a custom endpoint and isolates its vectors', async () => {
    const provider = ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER;
    const baseURL = 'https://custom.example.test/v1';
    const custom = { ...credentials, baseURL, provider };
    mocks.models.mockResolvedValue([{ id: selection.model, type: 'embedding' }]);
    await expect(fetchPublicLawEmbeddingModels(custom)).resolves.toEqual([selection.model]);
    expect(mocks.runtime).toHaveBeenCalledWith('openai', { ...credentials, baseURL });
    await expect(
      fetchPublicLawEmbeddingModels({ ...custom, baseURL: baseURL + '?key=unsafe' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(mocks.runtime).toHaveBeenCalledOnce();

    await addLaw(ids[0], ['Test source']);
    const input = {
      credentials: { ...credentials, baseURL },
      selection: { ...selection, provider },
    };
    await ingestPublicLawBatch(db, 'admin', input);
    await ingestPublicLawBatch(db, 'admin', input);
    await ingestPublicLawBatch(db, 'admin', {
      ...input,
      credentials: { ...credentials, baseURL: 'https://another.example.test/v1' },
    });
    const rows = await db.select().from(legalDocumentEmbeddings);
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((row) => row.provider)).size).toBe(2);
    expect(rows.every((row) => row.provider.startsWith('custom:'))).toBe(true);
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
      ingestPublicLawBatch(db, 'admin', {
        credentials: { ...credentials, baseURL: 'https://example.test/unused' },
        selection: { model: 'another-model', provider: 'ollama' },
      }),
    ).resolves.toEqual({ preparedDocuments: 1, stage: 'preparing' });
    expect(mocks.embeddings).not.toHaveBeenCalled();

    const newChunks = await db
      .select()
      .from(legalDocumentChunks)
      .where(eq(legalDocumentChunks.documentId, ids[0]))
      .orderBy(legalDocumentChunks.index);
    expect(newChunks.length).toBeGreaterThan(1);
    expect(newChunks.map((chunk) => chunk.text).join('')).toBe(paragraph);
    const total = newChunks.length + 1;
    await expect(
      ingestPublicLawBatch(db, 'admin', {
        credentials: { ...credentials, baseURL: 'https://example.test/unused' },
        selection: { model: 'another-model', provider: 'ollama' },
      }),
    ).resolves.toEqual({ dimensions: 3, embedded: 1, stage: 'embedding', total });
    expect(mocks.runtime).toHaveBeenCalledWith('openai', {});
    expect(mocks.embeddings.mock.calls[0][0].model).toBe(selection.model);

    const continuation = { dimensions: 3, selection };
    await expect(ingestPublicLawBatch(db, 'admin', continuation)).resolves.toEqual({
      dimensions: 3,
      embedded: total,
      stage: 'embedding',
      total,
    });
    await expect(ingestPublicLawBatch(db, 'admin', continuation)).resolves.toEqual({
      dimensions: 3,
      embedded: total,
      stage: 'embedding',
      total,
    });
    expect(mocks.embeddings).toHaveBeenCalledTimes(2);
    expect(await db.select().from(legalDocumentEmbeddings)).toHaveLength(total);
  });

  it('requires a manual selection and rejects provider batches with an incompatible vector size', async () => {
    await expect(ingestPublicLawBatch(db, 'admin', {})).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
    });
    await expect(ingestPublicLawBatch(db, 'admin', { selection })).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
    });
    await addLaw(ids[0], ['Test source']);
    await expect(
      ingestPublicLawBatch(db, 'admin', { credentials, selection }),
    ).resolves.toMatchObject({
      stage: 'preparing',
    });
    await expect(
      ingestPublicLawBatch(db, 'admin', { credentials, dimensions: 2, selection }),
    ).rejects.toMatchObject({
      code: 'BAD_GATEWAY',
    });
    expect(await db.select().from(legalDocumentEmbeddings)).toHaveLength(0);
    await expect(
      ingestPublicLawBatch(db, 'admin', { credentials, selection }),
    ).resolves.toMatchObject({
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

    await expect(ingestPublicLawBatch(db, 'admin', { credentials, selection })).resolves.toEqual({
      dimensions: 3,
      embedded: 1,
      stage: 'embedding',
      total: 1,
    });
    const [parts] = mocks.embeddings.mock.calls.map(([payload]) => payload.input as string[]);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join('')).toBe(text);
    const [embedding] = await db.select().from(legalDocumentEmbeddings);
    expect(embedding.chunkId).toBe('oversized-ingest-source');
    expect(embedding.embedding[0]).toBeCloseTo(
      parts.reduce((sum, part, index) => sum + (index + 1) * part.length, 0) / text.length,
    );
  });
});
