// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  deleteFile: vi.fn(),
  findById: vi.fn(),
  findByIds: vi.fn(),
  query: vi.fn(),
  trashLibraryItems: vi.fn(),
}));

vi.mock('@/business/server/trpc-middlewares/rbacPermission', () => ({
  withScopedPermission:
    () =>
    ({ ctx, next }: { ctx: unknown; next: (options: { ctx: unknown }) => unknown }) =>
      next({ ctx }),
}));
vi.mock('@/server/services/trash', () => ({
  TrashService: class {
    trashLibraryItems = mocks.trashLibraryItems;
  },
}));
vi.mock('../_helpers/knowledgeBaseAccess', () => ({
  assertContentsNotInRestrictedKnowledgeBase: vi.fn(),
  assertFileNotInRestrictedKnowledgeBase: vi.fn(),
  assertKnowledgeBaseBrowsable: vi.fn(),
  getRestrictedKnowledgeBaseIds: vi.fn(async () => []),
}));
vi.mock('./procedures', async () => ({
  fileProcedure: (await import('@/libs/trpc/lambda')).publicProcedure,
}));

const { removeRouter } = await import('./remove');
const { knowledgeItemsRouter } = await import('./knowledgeItems');

const ctx = {
  fileModel: { findById: mocks.findById, findByIds: mocks.findByIds },
  fileService: { deleteFile: mocks.deleteFile },
  knowledgeRepo: { query: mocks.query },
  serverDB: {},
  userId: 'member',
  workspaceId: 'workspace',
};
const files = removeRouter.createCaller(ctx as never);
const knowledge = knowledgeItemsRouter.createCaller(ctx as never);

describe('library delete routes', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("moves another member's visible file to Trash without calling object storage", async () => {
    mocks.findById.mockResolvedValue({ id: 'shared-file', userId: 'other-member' });

    await files.removeFile({ id: 'shared-file' });

    expect(mocks.trashLibraryItems).toHaveBeenCalledWith({ fileIds: ['shared-file'] });
    expect(mocks.deleteFile).not.toHaveBeenCalled();
  });

  it('refuses an inaccessible file and rejects a mixed bulk request as a unit', async () => {
    mocks.findByIds.mockResolvedValue([{ id: 'visible' }]);
    await expect(files.removeFile({ id: 'missing' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(files.removeFiles({ ids: ['visible', 'missing'] })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(mocks.trashLibraryItems).not.toHaveBeenCalled();
  });

  it('routes both documents and standalone files through one Trash mutation with exclusions', async () => {
    mocks.query.mockResolvedValue([
      {
        documentId: 'doc-1',
        fileId: 'file-1',
        fileType: 'custom/page',
        id: 'doc-1',
        sourceType: 'file',
      },
      { fileId: 'file-2', fileType: 'text/plain', id: 'file-2', sourceType: 'file' },
      { fileId: 'keep', fileType: 'text/plain', id: 'keep', sourceType: 'file' },
    ]);
    mocks.trashLibraryItems.mockResolvedValue([{ resourceId: 'doc-1' }, { resourceId: 'file-2' }]);

    await expect(knowledge.deleteKnowledgeItemsByQuery({ excludedIds: ['keep'] })).resolves.toEqual(
      { count: 2 },
    );
    expect(mocks.query).toHaveBeenCalledWith({
      excludeKnowledgeBaseIds: [],
      includeContent: false,
      includeContentPreview: false,
      limit: 501,
      offset: 0,
      showFilesInKnowledgeBase: false,
    });
    expect(mocks.trashLibraryItems).toHaveBeenCalledWith({
      documentIds: ['doc-1'],
      fileIds: ['file-2'],
    });
  });
});
