// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { adminRouter } from '@/server/routers/lambda/admin';
import type * as PublicLawCrawler from '@/server/services/admin/publicLawCrawler';

const mocks = vi.hoisted(() => ({
  applyPublicLawImportBatch: vi.fn(),
  discardPublicLawImportBatch: vi.fn(),
  findFirstUser: vi.fn(),
  getPublicLawImportBatch: vi.fn(),
  getPublicLawRevisionSyncStatus: vi.fn(),
  listPublicLawImportBatches: vi.fn(),
  previewPublicLawImport: vi.fn(),
  stagePublicLawImport: vi.fn(),
}));

vi.mock('@/database/core/dbAdaptor', () => ({
  getServerDB: async () => ({
    query: { users: { findFirst: mocks.findFirstUser } },
  }),
}));
vi.mock('@/server/services/admin/publicLawCrawler', async (importOriginal) => {
  const actual = await importOriginal<typeof PublicLawCrawler>();
  return {
    ...actual,
    applyPublicLawImportBatch: mocks.applyPublicLawImportBatch,
    discardPublicLawImportBatch: mocks.discardPublicLawImportBatch,
    getPublicLawImportBatch: mocks.getPublicLawImportBatch,
    getPublicLawRevisionSyncStatus: mocks.getPublicLawRevisionSyncStatus,
    listPublicLawImportBatches: mocks.listPublicLawImportBatches,
    previewPublicLawImport: mocks.previewPublicLawImport,
    stagePublicLawImport: mocks.stagePublicLawImport,
  };
});

const caller = (context: Parameters<typeof adminRouter.createCaller>[0] = {}) =>
  adminRouter.createCaller(context);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findFirstUser.mockResolvedValue({ role: 'user' });
});

describe('admin publicLawImport authorization', () => {
  it('rejects unauthenticated callers', async () => {
    await expect(caller().publicLawRevisionSyncStatus()).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    await expect(
      caller().stagePublicLawImport({ payload: [] }),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('rejects ordinary users and main-session admins', async () => {
    const member = caller({ adminSession: true, userId: 'ordinary-user' });
    await expect(member.previewPublicLawImport({ payload: [] })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(member.stagePublicLawImport({ payload: [] })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      member.applyPublicLawImportBatch({ batchId: 'pli_1' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      member.discardPublicLawImportBatch({ batchId: 'pli_1' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(member.listPublicLawImportBatches({ offset: 0 })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(member.publicLawRevisionSyncStatus()).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    mocks.findFirstUser.mockResolvedValue({ role: 'admin' });
    const webAdmin = caller({ adminSession: false, userId: 'admin-web' });
    await expect(webAdmin.applyPublicLawImportBatch({ batchId: 'pli_1' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(mocks.applyPublicLawImportBatch).not.toHaveBeenCalled();
  });

  it('allows authenticated system admins to invoke crawler import procedures', async () => {
    mocks.findFirstUser.mockResolvedValue({ role: 'admin' });
    mocks.previewPublicLawImport.mockResolvedValue({ summary: { total: 1 } });
    mocks.stagePublicLawImport.mockResolvedValue({ batch: { id: 'pli_1' }, reused: false });
    mocks.applyPublicLawImportBatch.mockResolvedValue({ appliedCount: 1, batchId: 'pli_1' });
    mocks.discardPublicLawImportBatch.mockResolvedValue({ batchId: 'pli_1', status: 'discarded' });
    mocks.getPublicLawImportBatch.mockResolvedValue({ id: 'pli_1' });
    mocks.listPublicLawImportBatches.mockResolvedValue({ hasMore: false, items: [] });
    mocks.getPublicLawRevisionSyncStatus.mockResolvedValue({ indexRevision: 1 });

    const admin = caller({ adminSession: true, userId: 'sys-admin' });
    await expect(admin.previewPublicLawImport({ payload: [] })).resolves.toEqual({
      summary: { total: 1 },
    });
    await expect(admin.stagePublicLawImport({ payload: [] })).resolves.toMatchObject({
      reused: false,
    });
    await expect(admin.applyPublicLawImportBatch({ batchId: 'pli_1' })).resolves.toMatchObject({
      appliedCount: 1,
    });
    await expect(admin.discardPublicLawImportBatch({ batchId: 'pli_1' })).resolves.toMatchObject({
      status: 'discarded',
    });
    await expect(admin.getPublicLawImportBatch({ batchId: 'pli_1' })).resolves.toEqual({
      id: 'pli_1',
    });
    await expect(admin.listPublicLawImportBatches({ offset: 0 })).resolves.toEqual({
      hasMore: false,
      items: [],
    });
    await expect(admin.publicLawRevisionSyncStatus()).resolves.toEqual({ indexRevision: 1 });
  });
});
