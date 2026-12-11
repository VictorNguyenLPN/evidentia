// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { files } from '@/database/schemas';

import { cleanupTestUser, createTestUser } from './__tests__/integration/setup';
import { fileShareRouter } from './fileShare';

const db = await getTestDB();
vi.mock('@/database/core/dbAdaptor', () => ({ getServerDB: () => db }));

const testUsers: string[] = [];
afterEach(async () => {
  for (const userId of testUsers.splice(0)) await cleanupTestUser(db, userId);
});

describe('file sharing', () => {
  it('lets the owner issue and revoke anonymous links to a personal upload', async () => {
    const ownerId = await createTestUser(db);
    const strangerId = await createTestUser(db);
    testUsers.push(ownerId, strangerId);
    const [file] = await db
      .insert(files)
      .values({
        fileType: 'text/plain',
        name: 'test.txt',
        size: 10,
        url: 'files/test.txt',
        userId: ownerId,
      })
      .returning();
    const owner = fileShareRouter.createCaller({ userId: ownerId });
    const stranger = fileShareRouter.createCaller({ userId: strangerId });
    const workspaceCaller = fileShareRouter.createCaller({ userId: ownerId, workspaceId: 'team' });
    const guest = fileShareRouter.createCaller({});
    const { id: fileId } = file;

    await expect(owner.getShareSettings({ fileId })).resolves.toBeNull();
    await expect(stranger.getShareSettings({ fileId })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(
      stranger.updateShareSettings({ fileId, visibility: 'link' }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(workspaceCaller.getShareSettings({ fileId })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(guest.updateShareSettings({ fileId, visibility: 'link' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });

    const share = await owner.updateShareSettings({ fileId, visibility: 'link' });
    expect(share?.shareId).toBeTruthy();
    const shareId = share!.shareId;
    const previewUrl = `/share/file/${shareId}`;
    await expect(guest.getSharedFile({ shareId })).resolves.toMatchObject({
      file: { downloadUrl: `${previewUrl}/download`, name: file.name, previewUrl },
      isOwner: false,
    });
    await expect(
      stranger.updateShareSettings({ fileId, visibility: 'private' }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    await owner.updateShareSettings({ fileId, visibility: 'private' });
    await expect(guest.getSharedFile({ shareId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  }, 30_000);
});
