import { CUSTOM_FOLDER_FILE_TYPE } from '@lobechat/const';
import { ordinaryDocumentAccessScope } from '@lobechat/types';
import { and, eq, inArray, isNull, or, type SQL, sql } from 'drizzle-orm';

import { serverDBEnv } from '@/config/db';
import { FileModel } from '@/database/models/file';
import { KnowledgeBaseModel } from '@/database/models/knowledgeBase';
import { ResourcePermissionModel } from '@/database/models/resourcePermission';
import type { TrashRegisterEntry } from '@/database/models/trash';
import { documents, files, knowledgeBases } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { documentMatchesAccessScope } from '@/database/utils/documentVisibility';
import { notAgentShareFile, notAgentShareFileReference } from '@/database/utils/fileVisibility';
import {
  isTrashed,
  restoreStamp,
  type SoftDeleteOptions,
  trashStamp,
} from '@/database/utils/softDelete';
import { buildWorkspaceWhere } from '@/database/utils/workspace';

import {
  type TrashCascade,
  type TrashHandler,
  type TrashHandlerContext,
  TrashRestoreError,
} from './types';

export interface LibraryTrashSelection {
  documentIds?: string[];
  fileIds?: string[];
}

type LibraryScope = Pick<TrashHandlerContext, 'db' | 'userId' | 'workspaceId'>;

const documentScope = ({ db, userId, workspaceId }: LibraryScope, includeTrashed = false) =>
  and(
    buildWorkspaceWhere({ userId, workspaceId, includeTrashed }, documents),
    documentMatchesAccessScope(documents.metadata, ordinaryDocumentAccessScope),
    notAgentShareFileReference(db, documents.fileId),
  );

const fileScope = ({ userId, workspaceId }: LibraryScope, includeTrashed = false) =>
  and(
    buildWorkspaceWhere({ userId, workspaceId, includeTrashed }, files),
    notAgentShareFile(files.metadata),
  );

const documentColumns = {
  fileId: documents.fileId,
  fileType: documents.fileType,
  id: documents.id,
  title: documents.title,
  visibility: documents.visibility,
};

const fileColumns = {
  fileType: files.fileType,
  id: files.id,
  name: files.name,
  size: files.size,
  visibility: files.visibility,
};

type TrashedDocument = Pick<typeof documents.$inferSelect, keyof typeof documentColumns>;
type TrashedFile = Pick<typeof files.$inferSelect, keyof typeof fileColumns>;

const documentEntry = (row: TrashedDocument): TrashRegisterEntry => ({
  meta: { kind: row.fileType },
  projectId: null,
  resourceId: row.id,
  resourceType: 'document',
  title: row.title,
});

const fileEntry = (row: TrashedFile): TrashRegisterEntry => ({
  meta: { kind: row.fileType, size: row.size },
  projectId: null,
  resourceId: row.id,
  resourceType: 'file',
  title: row.name,
});

export const softDeleteLibraryItems = async (
  ctx: TrashHandlerContext,
  selection: LibraryTrashSelection,
  options: SoftDeleteOptions,
  publicOnly = false,
): Promise<TrashCascade[]> => {
  const stamp = trashStamp(options.deletedAt);
  const updateDocuments = (where: SQL, publicOnly = false) =>
    ctx.db
      .update(documents)
      .set(stamp)
      .where(
        and(
          documentScope(ctx),
          where,
          publicOnly ? eq(documents.visibility, 'public') : undefined,
          options.restrictToCreator ? eq(documents.userId, ctx.userId) : undefined,
        ),
      )
      .returning(documentColumns);
  const updateFiles = (where: SQL, publicOnly = false) =>
    ctx.db
      .update(files)
      .set(stamp)
      .where(
        and(
          fileScope(ctx),
          where,
          publicOnly ? eq(files.visibility, 'public') : undefined,
          options.restrictToCreator ? eq(files.userId, ctx.userId) : undefined,
        ),
      )
      .returning(fileColumns);

  const collect = async (
    initialDocuments: TrashedDocument[],
    initialFiles: TrashedFile[],
    publicOnly: boolean,
  ) => {
    const entries: TrashRegisterEntry[] = [];
    let documentRows = initialDocuments;
    let fileRows = initialFiles;

    // A folder owns its descendants. A parsed file and its mirror document
    // travel together; the update predicates skip rows already in the bin.
    while (documentRows.length || fileRows.length) {
      entries.push(...documentRows.map(documentEntry), ...fileRows.map(fileEntry));
      const folders = documentRows
        .filter((row) => row.fileType === CUSTOM_FOLDER_FILE_TYPE)
        .map((row) => row.id);
      const backingFiles = documentRows.flatMap((row) => (row.fileId ? [row.fileId] : []));
      const mirrors = fileRows.map((row) => row.id);

      documentRows =
        folders.length || mirrors.length
          ? await updateDocuments(
              or(
                folders.length ? inArray(documents.parentId, folders) : undefined,
                mirrors.length
                  ? and(inArray(documents.fileId, mirrors), eq(documents.sourceType, 'file'))
                  : undefined,
              )!,
              publicOnly,
            )
          : [];
      fileRows =
        folders.length || backingFiles.length
          ? await updateFiles(
              or(
                folders.length ? inArray(files.parentId, folders) : undefined,
                backingFiles.length ? inArray(files.id, backingFiles) : undefined,
              )!,
              publicOnly,
            )
          : [];
    }
    return entries;
  };

  const cascades: TrashCascade[] = [];
  const targets = new Set(selection.documentIds ?? []);
  if (targets.size) {
    const rows = await ctx.db
      .select({
        id: documents.id,
        parentId: documents.parentId,
      })
      .from(documents)
      .where(and(documentScope(ctx), inArray(documents.id, [...targets])));
    // Process an explicitly selected parent first so its children appear under
    // it only once, regardless of the order in a bulk selection.
    const parents = new Map(rows.map((row) => [row.id, row.parentId]));
    for (const id of targets) {
      let current = id;
      const seen = new Set([current]);
      let parent = parents.get(current);
      while (parent && parents.has(parent) && !seen.has(parent)) {
        current = parent;
        seen.add(current);
        parent = parents.get(current);
      }
      for (const targetId of [...seen].reverse()) {
        if (!targets.delete(targetId)) continue;
        const [row] = await updateDocuments(eq(documents.id, targetId), publicOnly);
        if (!row) continue;
        const [root, ...children] = await collect(
          [row],
          [],
          !!ctx.workspaceId && row.visibility === 'public',
        );
        cascades.push({ children, root });
      }
    }
  }
  for (const id of new Set(selection.fileIds)) {
    const [row] = await updateFiles(eq(files.id, id), publicOnly);
    if (!row) continue;
    const [root, ...children] = await collect(
      [],
      [row],
      !!ctx.workspaceId && row.visibility === 'public',
    );
    cascades.push({ children, root });
  }

  return cascades;
};

const knowledgeBaseScope = ({ userId, workspaceId }: LibraryScope, includeTrashed = false) =>
  buildWorkspaceWhere({ userId, workspaceId, includeTrashed }, knowledgeBases);

export const softDeleteKnowledgeBases = async (
  ctx: TrashHandlerContext,
  ids: string[],
  options: SoftDeleteOptions,
): Promise<TrashCascade[]> => {
  if (!ids.length) return [];
  const model = new KnowledgeBaseModel(ctx.db, ctx.userId, ctx.workspaceId);
  const roots = await ctx.db
    .update(knowledgeBases)
    .set(trashStamp(options.deletedAt))
    .where(
      and(
        knowledgeBaseScope(ctx),
        inArray(knowledgeBases.id, ids),
        options.restrictToCreator ? eq(knowledgeBases.userId, ctx.userId) : undefined,
      ),
    )
    .returning({
      id: knowledgeBases.id,
      name: knowledgeBases.name,
      visibility: knowledgeBases.visibility,
    });
  const cascades: TrashCascade[] = [];
  for (const root of roots) {
    const fileIds = await model.findExclusiveFileIds(root.id);
    const pages = await ctx.db
      .select({ id: documents.id })
      .from(documents)
      .where(
        and(documentScope(ctx), eq(documents.knowledgeBaseId, root.id), isNull(documents.fileId)),
      );
    const members = await softDeleteLibraryItems(
      ctx,
      { documentIds: pages.map(({ id }) => id), fileIds },
      options,
      !!ctx.workspaceId && root.visibility === 'public',
    );
    cascades.push({
      children: members.flatMap((member) => [member.root, ...member.children]),
      root: {
        projectId: null,
        resourceId: root.id,
        resourceType: 'knowledgeBase',
        title: root.name,
      },
    });
  }
  return cascades;
};

const restoreDocument = async (ctx: TrashHandlerContext, ids: string[]) => {
  if (!ids.length) return [];
  return ctx.db
    .update(documents)
    .set(restoreStamp())
    .where(
      and(documentScope(ctx, true), isTrashed(documents.isDeleted), inArray(documents.id, ids)),
    )
    .returning({ id: documents.id });
};

const restoreFile = async (ctx: TrashHandlerContext, ids: string[]) => {
  if (!ids.length) return [];
  return ctx.db
    .update(files)
    .set(restoreStamp())
    .where(and(fileScope(ctx, true), isTrashed(files.isDeleted), inArray(files.id, ids)))
    .returning({ id: files.id });
};

const librarySources = {
  document: { scope: documentScope, table: documents },
  file: { scope: fileScope, table: files },
  knowledgeBase: { scope: knowledgeBaseScope, table: knowledgeBases },
};

const libraryHandler = (type: keyof typeof librarySources): TrashHandler => ({
  type,
  restore: async (ctx, root, children) => {
    const { scope, table } = librarySources[type];
    const [row] = await ctx.db
      .select({
        fileId: type === 'document' ? documents.fileId : sql<null>`null`,
        parentId: type === 'knowledgeBase' ? sql<null>`null` : librarySources[type].table.parentId,
      })
      .from(table)
      .where(and(scope(ctx, true), isTrashed(table.isDeleted), eq(table.id, root.resourceId)))
      .for('update');
    if (!row) throw new TrashRestoreError('notFound');

    const documentChildren = children
      .filter((child) => child.resourceType === 'document')
      .map((child) => child.resourceId);
    const fileChildren = children
      .filter((child) => child.resourceType === 'file')
      .map((child) => child.resourceId);

    if (row.parentId && !documentChildren.includes(row.parentId)) {
      const [parent] = await ctx.db
        .select({ id: documents.id })
        .from(documents)
        .where(
          and(
            documentScope(ctx, true),
            isTrashed(documents.isDeleted),
            eq(documents.id, row.parentId),
          ),
        );
      if (parent) throw new TrashRestoreError('parentTrashed');
    }
    if (row.fileId && !fileChildren.includes(row.fileId)) {
      const [file] = await ctx.db
        .select({ id: files.id })
        .from(files)
        .where(and(fileScope(ctx, true), isTrashed(files.isDeleted), eq(files.id, row.fileId)));
      if (file) throw new TrashRestoreError('parentTrashed');
    }

    if (type === 'document') documentChildren.push(root.resourceId);
    if (type === 'file') fileChildren.push(root.resourceId);
    if (type === 'knowledgeBase') {
      await ctx.db
        .update(knowledgeBases)
        .set(restoreStamp())
        .where(eq(knowledgeBases.id, root.resourceId));
    }
    await restoreDocument(ctx, documentChildren);
    await restoreFile(ctx, fileChildren);
  },
  purge: async (ctx, root, children) => {
    const urls = await ctx.db.transaction(async (tx) => {
      const db = tx as unknown as LobeChatDatabase;
      const scope = { db, userId: ctx.userId, workspaceId: ctx.workspaceId };
      const { scope: where, table } = librarySources[type];
      const [locked] = await tx
        .select({ id: table.id })
        .from(table)
        .where(and(where(scope, true), isTrashed(table.isDeleted), eq(table.id, root.resourceId)))
        .for('update');
      if (!locked) return [];

      const entries = [root, ...children];
      const documentIds = entries
        .filter((entry) => entry.resourceType === 'document')
        .map((entry) => entry.resourceId);
      if (documentIds.length > 0) {
        const deletedDocuments = await tx
          .delete(documents)
          .where(
            and(
              documentScope(scope, true),
              isTrashed(documents.isDeleted),
              inArray(documents.id, documentIds),
            ),
          )
          .returning({ id: documents.id });
        if (ctx.workspaceId) {
          const permissions = new ResourcePermissionModel(db, ctx.workspaceId);
          for (const document of deletedDocuments)
            await permissions.removeAll('document', document.id);
        }
      }
      if (type === 'knowledgeBase') {
        await tx.delete(knowledgeBases).where(eq(knowledgeBases.id, root.resourceId));
        if (ctx.workspaceId) {
          await new ResourcePermissionModel(db, ctx.workspaceId).removeAll(
            'knowledgeBase',
            root.resourceId,
          );
        }
      }

      const fileIds = entries
        .filter((entry) => entry.resourceType === 'file')
        .map((entry) => entry.resourceId);
      const removed = await new FileModel(db, ctx.userId, ctx.workspaceId).deleteMany(
        fileIds,
        serverDBEnv.REMOVE_GLOBAL_FILE,
        { transaction: tx, trashedOnly: true },
      );
      return removed.flatMap((file) =>
        file.url && !file.url.startsWith('internal://') ? [file.url] : [],
      );
    });
    if (urls.length) await ctx.fileService.deleteFiles(urls);
  },
});

export const documentHandler = libraryHandler('document');
export const fileHandler = libraryHandler('file');
export const knowledgeBaseHandler = libraryHandler('knowledgeBase');
