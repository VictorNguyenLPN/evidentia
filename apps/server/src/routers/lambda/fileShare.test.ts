// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { documents, files, users } from '@/database/schemas';
import { readPublicPage } from '@/server/services/personalPageShare';

import { cleanupTestUser, createTestUser } from './__tests__/integration/setup';
import { documentRouter } from './document';
import { knowledgeItemsRouter } from './file/knowledgeItems';
import { fileShareRouter } from './fileShare';
import { personalResourceShareRouter } from './personalResourceShare';

const db = await getTestDB();
vi.mock('@/database/core/dbAdaptor', () => ({ getServerDB: () => db }));
vi.mock('@/server/modules/S3');

const testUsers: string[] = [];
afterEach(async () => {
  for (const userId of testUsers.splice(0)) await cleanupTestUser(db, userId);
});

describe('file sharing', () => {
  it('keeps page link visibility and a direct Editor grant independent', async () => {
    const ownerId = await createTestUser(db);
    const editorId = await createTestUser(db);
    const visitorId = await createTestUser(db);
    testUsers.push(ownerId, editorId, visitorId);
    const email = 'page-editor@example.test';
    await db.update(users).set({ email, emailVerified: true }).where(eq(users.id, editorId));
    const [page] = await db
      .insert(documents)
      .values({
        content: 'First version',
        fileType: 'custom/document',
        source: 'editor',
        sourceType: 'api',
        title: 'Shared page',
        totalCharCount: 13,
        totalLineCount: 1,
        userId: ownerId,
      })
      .returning();
    const [file] = await db
      .insert(files)
      .values({
        fileType: 'application/pdf',
        name: 'Upload.pdf',
        size: 1,
        url: 'files/upload.pdf',
        userId: ownerId,
      })
      .returning();

    const ref = { id: page.id, kind: 'document' } as const;
    const owner = personalResourceShareRouter.createCaller({ userId: ownerId });
    const editorSharing = personalResourceShareRouter.createCaller({ userId: editorId });
    const editor = documentRouter.createCaller({ userId: editorId });
    const visitor = documentRouter.createCaller({ userId: visitorId });
    const visitorList = knowledgeItemsRouter.createCaller({ userId: visitorId });
    const editorList = knowledgeItemsRouter.createCaller({ userId: editorId });
    const shared = {
      category: 'pages',
      flatDocuments: true,
      includeContentPreview: false,
      personalSharesOnly: true,
    };

    await expect(
      editorSharing.setPageVisibility({ ...ref, visibility: 'link' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      owner.grantViewer({ accessLevel: 'edit', email, id: file.id, kind: 'file' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    const publicPage = await owner.setPageVisibility({ ...ref, visibility: 'link' });
    const shareId = publicPage!.shareId;
    expect(await readPublicPage(db, shareId)).toEqual({
      content: 'First version',
      title: 'Shared page',
    });
    expect((await visitorList.getKnowledgeItems(shared)).items).toEqual([]);
    expect(await visitor.getDocumentById({ id: page.id })).toBeUndefined();
    await readPublicPage(db, shareId, visitorId);
    expect((await visitorList.getKnowledgeItems(shared)).items).toMatchObject([
      { id: page.id, personalAccess: 'view', personalVisibility: 'public' },
    ]);
    await expect(
      visitor.updateDocument({
        expectedUpdatedAt: page.updatedAt,
        id: page.id,
        title: 'Unapproved edit',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await owner.grantViewer({ ...ref, accessLevel: 'edit', email });
    expect((await editorList.getKnowledgeItems(shared)).items).toMatchObject([
      { id: page.id, personalAccess: 'edit', personalVisibility: 'public' },
    ]);
    const edit = { expectedUpdatedAt: page.updatedAt, id: page.id, title: 'Edited title' };
    await expect(editor.updateDocument({ ...edit, parentId: null })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await editor.updateDocument({ ...edit, content: 'Edited content' });
    expect(await readPublicPage(db, shareId)).toEqual({
      content: 'Edited content',
      title: 'Edited title',
    });
    await expect(editor.updateDocument(edit)).rejects.toMatchObject({ code: 'CONFLICT' });

    await owner.setPageVisibility({ ...ref, visibility: 'private' });
    expect(await readPublicPage(db, shareId)).toBeUndefined();
    expect(await visitor.getDocumentById({ id: page.id })).toBeUndefined();
    expect((await visitorList.getKnowledgeItems(shared)).items).toEqual([]);
    expect((await editorList.getKnowledgeItems(shared)).items).toMatchObject([
      { id: page.id, personalAccess: 'edit', personalVisibility: 'private' },
    ]);

    await owner.setViewerAccess({ ...ref, accessLevel: 'view', viewerId: editorId });
    expect(await editor.getDocumentById({ id: page.id })).toMatchObject({
      editorData: null,
      personalAccess: 'view',
    });
    await expect(editor.updateDocument(edit)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await owner.revokeViewer({ ...ref, viewerId: editorId });
    expect(await editor.getDocumentById({ id: page.id })).toBeUndefined();
  }, 30_000);

  it('lists only opened, live shares for the signed-in viewer in Spaces', async () => {
    const ownerId = await createTestUser(db);
    const viewerId = await createTestUser(db);
    const otherId = await createTestUser(db);
    testUsers.push(ownerId, viewerId, otherId);
    const [file] = await db
      .insert(files)
      .values({
        fileType: 'application/pdf',
        name: 'Contract.pdf',
        size: 64,
        url: 'files/contract.pdf',
        userId: ownerId,
        metadata: { privateNote: 'owner only' },
      })
      .returning();
    const owner = fileShareRouter.createCaller({ userId: ownerId });
    const viewer = fileShareRouter.createCaller({ userId: viewerId });
    const share = await owner.updateShareSettings({ fileId: file.id, visibility: 'link' });
    const shareId = share!.shareId;
    const catalogue = knowledgeItemsRouter.createCaller({ userId: viewerId });
    const all = { flatDocuments: true, includePersonalShares: true, includeContentPreview: false };
    const shared = { flatDocuments: true, personalSharesOnly: true, includeContentPreview: false };
    expect((await catalogue.getKnowledgeItems(shared)).items).toEqual([]);
    await viewer.getSharedFile({ shareId });
    await viewer.getSharedFile({ shareId });
    const { items } = await catalogue.getKnowledgeItems({
      ...shared,
      q: 'contract',
      category: 'documents',
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: file.id,
      uploader: { id: ownerId },
      url: `/share/file/${shareId}`,
    });
    expect(items[0]).not.toHaveProperty('metadata');
    expect((await catalogue.getKnowledgeItems({ ...shared, category: 'images' })).items).toEqual(
      [],
    );
    expect(
      (await catalogue.getKnowledgeItems({ ...all, includePersonalShares: false })).items,
    ).toEqual([]);
    expect(
      (await knowledgeItemsRouter.createCaller({ userId: otherId }).getKnowledgeItems(shared))
        .items,
    ).toEqual([]);
    const workspaceCatalogue = knowledgeItemsRouter.createCaller({
      userId: viewerId,
      workspaceId: 'team',
    });
    expect(await workspaceCatalogue.getKnowledgeItems(shared)).toEqual({
      hasMore: false,
      items: [],
    });
    expect(await catalogue.resolveKnowledgeItemIds({ flatDocuments: true })).toEqual({
      ids: [],
      total: 0,
    });

    await db.insert(documents).values({
      id: 'docs_spaces_reader_note',
      fileType: 'custom/document',
      title: 'Reading notes',
      source: 'editor',
      sourceType: 'api',
      totalCharCount: 0,
      totalLineCount: 0,
      userId: viewerId,
    });
    const page = { ...all, limit: 1, sorter: 'name' as const, sortType: 'asc' as const };
    expect(await catalogue.getKnowledgeItems(page)).toMatchObject({
      hasMore: true,
      items: [{ id: file.id }],
    });
    expect(await catalogue.getKnowledgeItems({ ...page, offset: 1 })).toMatchObject({
      hasMore: false,
      items: [{ id: 'docs_spaces_reader_note' }],
    });
    expect(await catalogue.getKnowledgeItems({ ...shared, limit: 1 })).toMatchObject({
      hasMore: false,
      items: [{ id: file.id }],
    });
    expect((await catalogue.getKnowledgeItems({ ...shared, q: 'Reading notes' })).items).toEqual(
      [],
    );
    await owner.updateShareSettings({ fileId: file.id, visibility: 'private' });
    expect((await catalogue.getKnowledgeItems(shared)).items).toEqual([]);
  }, 30_000);

  it('lists direct grants without a visit and revokes access to both files and pages', async () => {
    const ownerId = await createTestUser(db);
    const viewerId = await createTestUser(db);
    const strangerId = await createTestUser(db);
    testUsers.push(ownerId, viewerId, strangerId);
    const email = 'spaces-viewer@example.test';
    await db.update(users).set({ email, emailVerified: true }).where(eq(users.id, viewerId));
    const [file] = await db
      .insert(files)
      .values({
        fileType: 'application/pdf',
        name: 'Private upload.pdf',
        size: 64,
        url: 'files/private-upload.pdf',
        userId: ownerId,
      })
      .returning();
    await db.insert(documents).values({
      content: 'Text from the shared PDF',
      fileId: file.id,
      fileType: 'custom/document',
      source: file.url,
      sourceType: 'file',
      title: file.name,
      totalCharCount: 24,
      totalLineCount: 1,
      userId: ownerId,
    });
    const [page] = await db
      .insert(documents)
      .values({
        content: 'Page body',
        editorData: { private: true },
        fileType: 'custom/document',
        title: 'Private page',
        source: 'document',
        sourceType: 'api',
        totalCharCount: 9,
        totalLineCount: 1,
        userId: ownerId,
      })
      .returning();
    const fileRef = { id: file.id, kind: 'file' } as const;
    const pageRef = { id: page.id, kind: 'document' } as const;
    const grants = personalResourceShareRouter.createCaller({ userId: ownerId });
    const viewerGrants = personalResourceShareRouter.createCaller({ userId: viewerId });
    const viewerDocs = documentRouter.createCaller({ userId: viewerId });
    const viewerFiles = fileShareRouter.createCaller({ userId: viewerId });
    const catalogue = knowledgeItemsRouter.createCaller({ userId: viewerId });
    const shared = { flatDocuments: true, personalSharesOnly: true, includeContentPreview: false };
    await expect(viewerGrants.grantViewer({ ...pageRef, email })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await grants.grantViewer({ ...fileRef, email });
    await grants.grantViewer({ ...pageRef, email });
    expect(await grants.listViewers(pageRef)).toMatchObject([{ id: viewerId, email }]);

    const listed = (await catalogue.getKnowledgeItems(shared)).items;
    expect(listed.map((item) => item.id).sort()).toEqual([file.id, page.id].sort());
    const shareId = listed.find((item) => item.id === file.id)!.shareId!;
    expect(await viewerFiles.getSharedFile({ shareId })).toMatchObject({ isOwner: false });
    await expect(viewerFiles.readSharedFileText({ shareId })).resolves.toBe(
      'Text from the shared PDF',
    );
    await expect(
      fileShareRouter.createCaller({ userId: strangerId }).readSharedFileText({ shareId }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      fileShareRouter.createCaller({ userId: strangerId }).getSharedFile({ shareId }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await viewerDocs.getDocumentById({ id: page.id })).toMatchObject({
      content: 'Page body',
      editorData: null,
    });
    expect(
      await documentRouter.createCaller({ userId: strangerId }).getDocumentById({ id: page.id }),
    ).toBeUndefined();

    await grants.revokeViewer({ ...fileRef, viewerId });
    await grants.revokeViewer({ ...pageRef, viewerId });
    await expect(viewerFiles.getSharedFile({ shareId })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(viewerFiles.readSharedFileText({ shareId })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(await viewerDocs.getDocumentById({ id: page.id })).toBeUndefined();
    expect((await catalogue.getKnowledgeItems(shared)).items).toEqual([]);
  }, 30_000);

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
