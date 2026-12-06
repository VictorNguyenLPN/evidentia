// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { legalDocumentRouter } from './legalDocument';

const { list, findById } = vi.hoisted(() => ({ list: vi.fn(), findById: vi.fn() }));
vi.mock('@/database/models/legalDocument', () => ({
  LegalDocumentModel: class {
    list = list;
    findById = findById;
  },
}));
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
    expect(list).not.toHaveBeenCalled();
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
