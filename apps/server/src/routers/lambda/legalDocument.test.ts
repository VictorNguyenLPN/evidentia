// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { legalDocumentRouter } from './legalDocument';

const { list, findById, getEmbeddingStats, getServerDefaultFilesConfig } = vi.hoisted(() => ({
  list: vi.fn(),
  findById: vi.fn(),
  getEmbeddingStats: vi.fn(),
  getServerDefaultFilesConfig: vi.fn(),
}));
vi.mock('@/database/models/legalDocument', () => ({
  LegalDocumentModel: class {
    list = list;
    findById = findById;
    getEmbeddingStats = getEmbeddingStats;
  },
}));
vi.mock('@/server/globalConfig', () => ({ getServerDefaultFilesConfig }));
vi.mock('@/libs/trpc/lambda/middleware', () => ({
  serverDatabase: ({ ctx, next }: { ctx: object; next: (input: { ctx: object }) => unknown }) =>
    next({ ctx }),
}));

const caller = (userId?: string) =>
  legalDocumentRouter.createCaller({ userId } as Parameters<
    typeof legalDocumentRouter.createCaller
  >[0]);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('shared legal API', () => {
  it('requires authentication', async () => {
    await expect(caller().list()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(caller().embeddingSummary()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(caller().searchText({ query: 'legal phrase' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    expect(list).not.toHaveBeenCalled();
    expect(getEmbeddingStats).not.toHaveBeenCalled();
  });
  it('rejects text queries outside the supported input bounds', async () => {
    await expect(caller('first-user').searchText({ query: '  a  ' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await expect(
      caller('first-user').searchText({ page: 101, query: 'legal phrase' }),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });
  it('uses the deployment embedding recommendation independently of the stored models', async () => {
    const recommendedModel = { provider: 'configured-provider', model: 'configured-model' };
    const stats = {
      documentCount: 0,
      eligibleDocumentCount: 5,
      metadataOnlyDocumentCount: 2,
      models: [],
      vectorCount: 0,
    };
    getEmbeddingStats.mockResolvedValue(stats);
    getServerDefaultFilesConfig.mockReturnValue({ embeddingModel: recommendedModel });
    await expect(caller('first-user').embeddingSummary()).resolves.toEqual({
      ...stats,
      recommendedModel,
    });
  });
  it('serves the same curated corpus to different accounts', async () => {
    list.mockResolvedValue([{ id: 'shared-law', title: 'Law' }]);
    expect(await caller('first-user').list()).toEqual(await caller('second-user').list());
    expect(list).toHaveBeenCalledTimes(2);
  });
  it('does not fall back to a private document for an unknown shared-law ID', async () => {
    findById.mockResolvedValue(null);
    await expect(caller('second-user').get({ id: 'private-page-id' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(findById).toHaveBeenCalledWith('private-page-id');
  });
});
