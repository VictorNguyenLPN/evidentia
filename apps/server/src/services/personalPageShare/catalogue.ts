import { and, eq, inArray, isNull } from 'drizzle-orm';

import { documentShares, fileShares, personalResourceViewers } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import type { FileListItem } from '@/types/files';

/** Enrich only the current page of Spaces rows with personal sharing state. */
export const addPersonalSharingState = async (
  db: LobeChatDatabase,
  items: FileListItem[],
  viewerId: string,
): Promise<FileListItem[]> => {
  const fileIds = items.flatMap((item) =>
    item.sourceType === 'file' ? [item.fileId ?? item.id] : [],
  );
  const pageIds = items.flatMap((item) => (item.sourceType === 'document' ? [item.id] : []));
  const [publicFiles, publicPages, editablePages] = await Promise.all([
    fileIds.length
      ? db
          .select({ id: fileShares.fileId, owner: fileShares.userId })
          .from(fileShares)
          .where(
            and(
              inArray(fileShares.fileId, fileIds),
              eq(fileShares.visibility, 'link'),
              isNull(fileShares.workspaceId),
            ),
          )
      : [],
    pageIds.length
      ? db
          .select({ id: documentShares.documentId, owner: documentShares.userId })
          .from(documentShares)
          .where(
            and(
              inArray(documentShares.documentId, pageIds),
              eq(documentShares.visibility, 'link'),
              isNull(documentShares.workspaceId),
            ),
          )
      : [],
    pageIds.length
      ? db
          .select({
            id: personalResourceViewers.documentId,
            owner: personalResourceViewers.ownerId,
          })
          .from(personalResourceViewers)
          .where(
            and(
              inArray(personalResourceViewers.documentId, pageIds),
              eq(personalResourceViewers.viewerId, viewerId),
              eq(personalResourceViewers.accessLevel, 'edit'),
            ),
          )
      : [],
  ]);
  const filesById = new Map(publicFiles.map(({ id, owner }) => [id, owner]));
  const pagesById = new Map(publicPages.map(({ id, owner }) => [id, owner]));
  const editsById = new Set(editablePages.map(({ id, owner }) => `${owner}:${id}`));

  return items.map((item) => {
    const isFile = item.sourceType === 'file';
    const publicOwner = isFile ? filesById.get(item.fileId ?? item.id) : pagesById.get(item.id);
    const canEdit = !isFile && editsById.has(`${item.userId}:${item.id}`);
    return {
      ...item,
      personalAccess: canEdit ? 'edit' : 'view',
      personalVisibility: publicOwner && publicOwner === item.userId ? 'public' : 'private',
    };
  });
};
