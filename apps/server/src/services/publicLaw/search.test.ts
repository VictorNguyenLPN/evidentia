// @vitest-environment node
import { expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import { retrievePublicLaw } from './search';

const mocks = vi.hoisted(() => ({
  exact: vi.fn(),
  inventory: vi.fn(),
}));

vi.mock('@/database/models/legalDocumentVectorSearch', () => ({
  findLegalDocumentArticleChunks: mocks.exact,
  searchLegalDocumentVectors: vi.fn(),
}));
vi.mock('@/database/models/legalDocument', () => ({
  LegalDocumentModel: class {
    getEmbeddingInventory = mocks.inventory;
  },
}));

it('returns an exact article without asking the embedding provider for supplemental results', async () => {
  const hits = [{ chunkId: 'provision', excerpt: 'Example provision' }];
  mocks.exact.mockResolvedValue(hits);

  const db = {} as LobeChatDatabase;
  const signal = new AbortController().signal;
  await expect(retrievePublicLaw(db, 'reader', 'Điều 1 của 100/2015/QH13', signal)).resolves.toBe(
    hits,
  );
  expect(mocks.exact).toHaveBeenCalledWith(
    db,
    { article: '1', identity: '100/2015/QH13', clause: undefined },
    expect.any(Number),
  );
  expect(mocks.inventory).not.toHaveBeenCalled();
});
