// @vitest-environment node
import { CUSTOM_FOLDER_FILE_TYPE } from '@lobechat/const';
import { getTestDB } from '@lobechat/database/test-utils';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DocumentModel } from '@/database/models/document';
import { FileModel } from '@/database/models/file';
import { KnowledgeBaseModel } from '@/database/models/knowledgeBase';
import { ProjectModel } from '@/database/models/project';
import {
  documents,
  files,
  knowledgeBaseFiles,
  knowledgeBases,
  users,
  workspaces,
} from '@/database/schemas';

import { TrashService } from '../index';

const { deleteFiles } = vi.hoisted(() => ({ deleteFiles: vi.fn() }));
vi.mock('@/server/services/file', () => ({
  FileService: class {
    deleteFiles = deleteFiles;
  },
}));
vi.mock('@/server/utils/scheduleAfterResponse', () => ({ after: vi.fn(), afterUnscoped: vi.fn() }));

const db = await getTestDB();
const owner = 'test-library-trash-owner';
const stranger = 'test-library-trash-stranger';
const workspaceId = 'library-trash-workspace';
const trash = new TrashService(db, owner);

const createFile = async (values: Partial<typeof files.$inferInsert> = {}) => {
  const [row] = await db
    .insert(files)
    .values({
      fileType: 'text/plain',
      name: 'evidence.txt',
      size: 4,
      url: 'internal://library-trash',
      userId: owner,
      ...values,
    })
    .returning();
  return row;
};
const createDocument = async (values: Partial<typeof documents.$inferInsert> = {}) => {
  const [row] = await db
    .insert(documents)
    .values({
      fileType: 'custom/page',
      source: 'test-library-trash',
      sourceType: 'api',
      title: 'Test page',
      totalCharCount: 0,
      totalLineCount: 0,
      userId: owner,
      ...values,
    })
    .returning();
  return row;
};
const docModel = new DocumentModel(db, owner);
const fileModel = new FileModel(db, owner);

describe('library resources in Trash', () => {
  beforeEach(async () => {
    await db.insert(users).values([{ id: owner }, { id: stranger }]);
    deleteFiles.mockClear();
  });

  afterEach(async () => {
    await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
    await db.delete(users).where(eq(users.id, owner));
    await db.delete(users).where(eq(users.id, stranger));
  });

  it('hides an upload and its parsed document until restored, including unscoped file readers', async () => {
    const file = await createFile();
    const mirror = await createDocument({ fileId: file.id, sourceType: 'file' });
    const [item] = await trash.trashLibraryItems({ fileIds: [file.id] });

    expect(await fileModel.findById(file.id)).toBeUndefined();
    expect(await FileModel.getFileById(db, file.id)).toBeUndefined();
    expect(await docModel.findById(mirror.id)).toBeUndefined();
    expect((await trash.list()).items).toMatchObject([
      { resourceId: file.id, resourceType: 'file', title: file.name },
    ]);
    expect(await trash.trashLibraryItems({ fileIds: [file.id] })).toEqual([]);
    expect(deleteFiles).not.toHaveBeenCalled();

    const restored = await trash.restore([item.id]);
    expect(restored.failed).toEqual([]);
    expect(await fileModel.findById(file.id)).toMatchObject({ id: file.id, url: file.url });
    expect(await docModel.findById(mirror.id)).toMatchObject({ fileId: file.id });
    expect((await trash.list()).items).toEqual([]);
  });

  it('moves a page tree as one item and restores its children without changing their IDs', async () => {
    const folder = await createDocument({ fileType: CUSTOM_FOLDER_FILE_TYPE, title: 'Folder' });
    const page = await createDocument({ parentId: folder.id });
    const file = await createFile({ parentId: folder.id });

    const roots = await trash.trashLibraryItems({
      documentIds: [page.id, folder.id],
      fileIds: [file.id],
    });
    expect(roots).toMatchObject([{ resourceId: folder.id, resourceType: 'document' }]);
    expect(await fileModel.findById(file.id)).toBeUndefined();
    expect(await docModel.findById(page.id)).toBeUndefined();

    expect((await trash.restore([roots[0].id])).failed).toEqual([]);
    expect(await docModel.findById(page.id)).toMatchObject({ parentId: folder.id });
    expect(await fileModel.findById(file.id)).toMatchObject({ parentId: folder.id });
  });

  it('preserves an independent deletion and requires its folder to be restored first', async () => {
    const folder = await createDocument({ fileType: CUSTOM_FOLDER_FILE_TYPE });
    const file = await createFile({ parentId: folder.id });
    const [fileRoot] = await trash.trashLibraryItems({ fileIds: [file.id] });
    const [folderRoot] = await trash.trashLibraryItems({ documentIds: [folder.id] });

    expect((await trash.restore([fileRoot.id])).failed).toEqual([
      { code: 'parentTrashed', id: fileRoot.id },
    ]);
    expect((await trash.restore([fileRoot.id, folderRoot.id])).failed).toEqual([]);
    expect(await fileModel.findById(file.id)).toMatchObject({ parentId: folder.id });
  });

  it('restores a knowledge base and its exclusive files, leaving shared files available', async () => {
    await db.insert(knowledgeBases).values([
      { id: 'trash-kb', name: 'Library', userId: owner },
      { id: 'other-kb', name: 'Other library', userId: owner },
    ]);
    const exclusive = await createFile({ name: 'exclusive.txt' });
    const shared = await createFile({ name: 'shared.txt' });
    await db.insert(knowledgeBaseFiles).values([
      { fileId: exclusive.id, knowledgeBaseId: 'trash-kb', userId: owner },
      { fileId: shared.id, knowledgeBaseId: 'trash-kb', userId: owner },
      { fileId: shared.id, knowledgeBaseId: 'other-kb', userId: owner },
    ]);
    const knowledgeBaseModel = new KnowledgeBaseModel(db, owner);

    const [root] = await trash.trashKnowledgeBases(['trash-kb']);
    expect(root).toMatchObject({ resourceId: 'trash-kb', resourceType: 'knowledgeBase' });
    expect(await knowledgeBaseModel.findById('trash-kb')).toBeUndefined();
    expect(await fileModel.findById(exclusive.id)).toBeUndefined();
    expect(await fileModel.findById(shared.id)).toBeDefined();

    expect((await trash.restore([root.id])).failed).toEqual([]);
    expect(await knowledgeBaseModel.findById('trash-kb')).toBeDefined();
    expect(await fileModel.findById(exclusive.id)).toBeDefined();
  });

  it('restores a project with its original ID', async () => {
    const model = new ProjectModel(db, owner);
    const project = await model.create({ name: 'Trash sample project' });

    expect(await trash.trashProject(project.id)).toMatchObject({ id: project.id, isDeleted: true });
    expect(await model.findById(project.id)).toBeNull();
    const [root] = (await trash.list({ resourceType: 'project' })).items;
    expect(root).toMatchObject({ resourceId: project.id, resourceType: 'project' });
    expect((await trash.restore([root.id])).failed).toEqual([]);
    expect(await model.findById(project.id)).toMatchObject({ id: project.id, name: project.name });
  });

  it('keeps another user’s resources private and physically removes only a purged resource', async () => {
    const own = await createFile();
    const other = await createDocument({ userId: stranger });
    const roots = await trash.trashLibraryItems({ documentIds: [other.id], fileIds: [own.id] });
    expect(roots).toMatchObject([{ resourceId: own.id }]);
    expect(await new TrashService(db, stranger).purge([roots[0].id])).toEqual({
      blocked: [],
      purged: 0,
    });

    expect(await trash.purge([roots[0].id])).toEqual({ blocked: [], purged: 1 });
    expect(await db.query.files.findFirst({ where: eq(files.id, own.id) })).toBeUndefined();
    expect(await new DocumentModel(db, stranger).findById(other.id)).toBeDefined();
  });

  it('keeps a private Workspace file out of the public Trash and another member’s scope', async () => {
    await db
      .insert(workspaces)
      .values({ id: workspaceId, name: 'Library test', primaryOwnerId: owner, slug: workspaceId });
    const mine = await createFile({ visibility: 'private', workspaceId });
    const ownerTrash = new TrashService(db, owner, workspaceId);
    const otherTrash = new TrashService(db, stranger, workspaceId);

    expect(await otherTrash.trashLibraryItems({ fileIds: [mine.id] })).toEqual([]);
    const [root] = await ownerTrash.trashLibraryItems({ fileIds: [mine.id] });
    expect((await otherTrash.list({ visibility: 'public' })).items).toEqual([]);
    expect(
      (await otherTrash.list({ deletedByUserId: stranger, visibility: 'private' })).items,
    ).toEqual([]);
    expect(
      (await ownerTrash.list({ deletedByUserId: owner, visibility: 'private' })).items,
    ).toMatchObject([{ id: root.id, resourceId: mine.id }]);
  });
});
