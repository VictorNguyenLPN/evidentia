// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import { afterEach, expect, it, vi } from 'vitest';

import { cleanupTestUser, createTestUser } from '../__tests__/integration/setup';
import { uploadRouter } from './upload';

const db = await getTestDB();
vi.mock('@/database/core/dbAdaptor', () => ({ getServerDB: () => db }));

const { findLatest } = vi.hoisted(() => ({ findLatest: vi.fn() }));
vi.mock('@/server/services/fileUpload', () => ({
  FileUploadService: vi.fn(function () {
    return { findLatest, hasAnyLiveSession: async () => false };
  }),
}));
vi.mock('@/server/services/file', () => ({
  FileService: vi.fn(function () {
    return {
      getFileAccessUrl: async ({ url }: { url: string }) => url,
      getFileMetadata: async () => ({ contentLength: 10 }),
    };
  }),
}));

const testUsers: string[] = [];
afterEach(async () => {
  for (const userId of testUsers.splice(0)) await cleanupTestUser(db, userId);
});

it('numbers same-name uploads even when they reuse identical bytes, but reuses an upload ID on retry', async () => {
  const ownerId = await createTestUser(db);
  const otherUserId = await createTestUser(db);
  testUsers.push(ownerId, otherUserId);
  const caller = uploadRouter.createCaller({ userId: ownerId });
  const upload = {
    fileType: 'application/x-tex',
    hash: 'library-name-test',
    name: 'main_%25.tex',
    size: 10,
    url: 'files/library-name-test.tex',
  };
  const first = await caller.createFile({ ...upload, libraryUploadId: 'private-test-first' });
  expect(first.name).toBe(upload.name);
  findLatest.mockResolvedValue({ fileId: first.id, status: 'settled' });

  const [second, third] = await Promise.all([
    caller.createFile({ ...upload, libraryUploadId: 'private-test-second' }),
    caller.createFile({ ...upload, libraryUploadId: 'private-test-third' }),
  ]);
  expect([second.name, third.name].sort()).toEqual([`${upload.name} (2)`, `${upload.name} (3)`]);
  expect(new Set([first.id, second.id, third.id]).size).toBe(3);
  await expect(
    caller.createFile({ ...upload, libraryUploadId: 'private-test-second' }),
  ).resolves.toEqual(second);

  findLatest.mockResolvedValue(undefined);
  const otherUser = uploadRouter.createCaller({ userId: otherUserId });
  await expect(
    otherUser.createFile({ ...upload, libraryUploadId: 'private-test-first' }),
  ).resolves.toMatchObject({ name: upload.name });
}, 30_000);
