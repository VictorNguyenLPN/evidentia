// @vitest-environment node
import { expect, it, vi } from 'vitest';

import type { LegalDocumentSearchHit } from '@/database/models/legalDocumentVectorSearch';
import type { LobeChatDatabase } from '@/database/types';

import { fusePublicLawRanks, retrievePublicLaw } from './search';

const mocks = vi.hoisted(() => ({
  dense: vi.fn(),
  exact: vi.fn(),
  inventory: vi.fn(),
  keyword: vi.fn(),
  revision: vi.fn(async () => 1),
}));

vi.mock('@/database/models/legalDocumentVectorSearch', () => ({
  findLegalDocumentArticleChunks: mocks.exact,
  searchLegalDocumentVectors: mocks.dense,
}));
vi.mock(import('@/database/models/legalDocumentIndex'), async (importOriginal) => ({
  ...(await importOriginal()),
  getLegalIndexRevision: mocks.revision,
}));
vi.mock('@/envs/knowledge', () => ({
  knowledgeEnv: { DEFAULT_FILES_CONFIG: 'embedding_model=openai/test-embedding' },
}));
vi.mock('@/server/modules/ModelRuntime', () => ({
  initManagedProviderRuntime: async () => ({ embeddings: async () => [[1, 0]] }),
  initModelRuntimeWithUserPayloadAsync: async () => ({ embeddings: async () => [[1, 0]] }),
}));
vi.mock('@/database/models/legalDocument', () => ({
  LegalDocumentModel: class {
    getEmbeddingConfigurations = mocks.inventory;
  },
}));
vi.mock('./keywordSearch', () => ({ retrievePublicLawByKeyword: mocks.keyword }));

it('returns an exact article without asking the embedding provider for supplemental results', async () => {
  const hits = [
    { chunkId: 'provision', documentId: 'law-1', title: 'Law 1', excerpt: 'Example provision' },
  ];
  mocks.exact.mockResolvedValue(hits);

  const db = {} as LobeChatDatabase;
  const signal = new AbortController().signal;
  const reportStep = vi.fn();
  await expect(
    retrievePublicLaw(db, 'reader', 'Điều 1 của 100/2015/QH13', signal, { reportStep }),
  ).resolves.toBe(hits);
  expect(reportStep.mock.calls).toEqual([
    [
      {
        count: hits.length,
        documents: [{ documentId: 'law-1', title: 'Law 1' }],
        kind: 'exact',
        status: 'found',
      },
    ],
  ]);
  expect(mocks.exact).toHaveBeenCalledWith(
    db,
    { article: '1', identity: '100/2015/QH13', clause: undefined },
    expect.any(Number),
    5,
  );
  expect(mocks.inventory).not.toHaveBeenCalled();
});

it('looks up a provision when its law is named with an edition year', async () => {
  const hits = [{ chunkId: 'named-provision', excerpt: 'Example provision' }];
  mocks.exact.mockResolvedValueOnce(hits);
  const db = {} as LobeChatDatabase;

  await expect(
    retrievePublicLaw(
      db,
      'reader',
      'Điều 120 của Bộ luật Hình sự năm 2015 quy định gì?',
      new AbortController().signal,
      { topK: 2 },
    ),
  ).resolves.toBe(hits);
  expect(mocks.exact).toHaveBeenLastCalledWith(
    db,
    { article: '120', clause: undefined, title: 'Bộ luật Hình sự', year: '2015' },
    1100,
    2,
  );
});

it('looks up only the points named in a single article and clause', async () => {
  mocks.exact.mockResolvedValue([{ chunkId: 'point-a', excerpt: 'Example point' }]);
  const db = {} as LobeChatDatabase;

  await retrievePublicLaw(
    db,
    'reader',
    'Điểm a, c, và đ, khoản 1 Điều 3 của 100/2015/QH13',
    new AbortController().signal,
    { topK: 3 },
  );

  expect(mocks.exact).toHaveBeenLastCalledWith(
    db,
    { article: '3', clause: '1', identity: '100/2015/QH13', points: ['a', 'c', 'đ'] },
    expect.any(Number),
    3,
  );
});

it('uses the BM25S branch exclusively in keyword mode, even when a number is given', async () => {
  mocks.exact.mockClear();
  mocks.inventory.mockClear();
  const hits = [
    { chunkId: 'bm25-hit', documentId: 'law-1', excerpt: 'Keyword hit', score: 8, title: 'Law 1' },
    { chunkId: 'bm25-hit-2', documentId: 'law-1', excerpt: 'Second hit', score: 7, title: 'Law 1' },
    { chunkId: 'bm25-hit-3', documentId: 'law-2', excerpt: 'Third hit', score: 6, title: 'Law 2' },
  ];
  mocks.keyword.mockResolvedValue(hits);
  const db = {} as LobeChatDatabase;
  const query = 'Điều 120 của 100/2015/QH13';
  const reportStep = vi.fn();

  await expect(
    retrievePublicLaw(db, 'reader', query, new AbortController().signal, {
      mode: 'keyword',
      reportStep,
      topK: 12,
    }),
  ).resolves.toBe(hits);
  expect(reportStep.mock.calls).toEqual([
    [
      {
        count: hits.length,
        documents: [
          { documentId: 'law-1', title: 'Law 1' },
          { documentId: 'law-2', title: 'Law 2' },
        ],
        kind: 'bm25',
        status: 'found',
      },
    ],
  ]);
  expect(mocks.keyword).toHaveBeenLastCalledWith(db, query, 12, 1100, expect.any(AbortSignal));
  expect(mocks.exact).not.toHaveBeenCalled();
  expect(mocks.inventory).not.toHaveBeenCalled();
});

it('fuses candidate ranks regardless of the incompatible input score scales', () => {
  const hit = (chunkId: string, score: number): LegalDocumentSearchHit => ({
    chunkId,
    documentId: 'law',
    documentUpdatedAt: '2026-01-01',
    effectDate: null,
    effectStatus: null,
    excerpt: chunkId,
    hierarchyPath: [],
    identity: '1/2025/QH15',
    score,
    title: 'Law',
  });
  const dense = [hit('dense-only', 0.99), hit('both', 0.7)];
  const keyword = [hit('keyword-only', 30), hit('both', 10), hit('another-keyword', 3)];

  expect(fusePublicLawRanks([dense, keyword], 3).map(({ chunkId }) => chunkId)).toEqual([
    'both',
    'dense-only',
    'keyword-only',
  ]);
});

it('returns keyword evidence when the dense branch fails in hybrid mode', async () => {
  const reportStep = vi.fn();
  mocks.inventory.mockRejectedValueOnce(new Error('Embedding index unavailable'));
  const keyword = [
    {
      chunkId: 'keyword-only',
      documentId: 'law-1',
      excerpt: 'Keyword evidence',
      score: 8,
      title: 'Law 1',
    },
  ];
  mocks.keyword.mockResolvedValueOnce(keyword);

  await expect(
    retrievePublicLaw(
      {} as LobeChatDatabase,
      'reader',
      'Tội trộm cắp tài sản',
      new AbortController().signal,
      { mode: 'hybrid', reportStep },
    ),
  ).resolves.toMatchObject([{ chunkId: 'keyword-only', excerpt: 'Keyword evidence' }]);
  expect(reportStep.mock.calls).toEqual([
    [{ kind: 'dense', status: 'failed' }],
    [
      {
        count: 1,
        documents: [{ documentId: 'law-1', title: 'Law 1' }],
        kind: 'bm25',
        status: 'found',
      },
    ],
    [
      {
        count: 1,
        documents: [{ documentId: 'law-1', title: 'Law 1' }],
        kind: 'hybrid',
        status: 'found',
      },
    ],
  ]);
});

it.each(['dense', 'keyword'] as const)(
  'retains evidence when the %s branch times out',
  async (slow) => {
    vi.useFakeTimers();
    try {
      const hit = { chunkId: 'completed', excerpt: 'Evidence', score: 1 };
      mocks.inventory.mockResolvedValueOnce([
        {
          dimensions: 2,
          documentCount: 1,
          model: 'test-embedding',
          provider: 'openai',
          vectorCount: 1,
        },
      ]);
      mocks.dense.mockImplementationOnce(async () =>
        slow === 'dense' ? new Promise(() => {}) : [hit],
      );
      mocks.keyword.mockImplementationOnce(async () =>
        slow === 'keyword' ? new Promise(() => {}) : [hit],
      );

      const result = retrievePublicLaw(
        {} as LobeChatDatabase,
        'reader',
        'fixture query',
        new AbortController().signal,
      );
      const check = expect(result).resolves.toMatchObject([{ chunkId: 'completed' }]);
      await vi.advanceTimersByTimeAsync(10_000);
      await check;
    } finally {
      vi.useRealTimers();
    }
  },
);

it('reuses published coverage and refreshes it when the revision changes', async () => {
  const db = {} as LobeChatDatabase;
  const signal = new AbortController().signal;
  mocks.inventory.mockClear();
  mocks.inventory.mockResolvedValue([]);
  const search = () => retrievePublicLaw(db, 'reader', 'fixture query', signal, { mode: 'dense' });
  await search();
  await search();
  expect(mocks.inventory).toHaveBeenCalledTimes(1);
  mocks.revision.mockResolvedValueOnce(2);
  await search();
  expect(mocks.inventory).toHaveBeenCalledTimes(2);
});

it('honors caller cancellation while both search branches are pending', async () => {
  mocks.inventory.mockImplementationOnce(() => new Promise(() => {}));
  mocks.keyword.mockImplementationOnce(() => new Promise(() => {}));
  const controller = new AbortController();
  const result = retrievePublicLaw(
    {} as LobeChatDatabase,
    'reader',
    'fixture query',
    controller.signal,
  );
  const check = expect(result).rejects.toMatchObject({ name: 'AbortError' });
  controller.abort();
  await check;
});

it('records the failed search branch without logging upstream text', async () => {
  const failure = Object.assign(new Error('Sensitive upstream text'), {
    code: 'BAD_GATEWAY',
    cause: { code: 'ENOENT' },
  });
  mocks.inventory.mockResolvedValueOnce([]);
  mocks.keyword.mockRejectedValueOnce(failure);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    await expect(
      retrievePublicLaw(
        {} as LobeChatDatabase,
        'reader',
        'Test query',
        new AbortController().signal,
      ),
    ).rejects.toThrow();
    expect(warn).toHaveBeenCalledWith(
      '[public-law] Search failed',
      expect.objectContaining({ causeCode: 'ENOENT', code: 'BAD_GATEWAY', stage: 'keyword' }),
    );
    expect(JSON.stringify(warn.mock.calls)).not.toContain('Sensitive upstream text');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('Test query');
  } finally {
    warn.mockRestore();
  }
});

it('expands the candidate pool when Hybrid Top K exceeds twenty', async () => {
  mocks.inventory.mockResolvedValueOnce([]);
  mocks.keyword.mockImplementationOnce(async (_db, _query, limit: number) =>
    Array.from({ length: limit }, (_, index) => ({ chunkId: `chunk-${index}`, score: 8 })),
  );

  await expect(
    retrievePublicLaw(
      {} as LobeChatDatabase,
      'reader',
      'Tội trộm cắp tài sản',
      new AbortController().signal,
      {
        topK: 24,
      },
    ),
  ).resolves.toHaveLength(24);
});
