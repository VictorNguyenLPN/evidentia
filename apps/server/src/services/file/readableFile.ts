import type { LobeChatDatabase } from '@lobechat/database';
import { TRPCError } from '@trpc/server';

import { FileModel } from '@/database/models/file';
import { WorkspaceMemberModel } from '@/database/models/workspaceMember';
import { resolveEnterpriseContentScopes } from '@/server/services/enterpriseKnowledge/contentAccess';
import { assertFileNotInRestrictedKnowledgeBase } from '@/server/services/knowledgeBaseAccess';

/** Resolve the stored object only after checking the reader's scope and library access. */
export const findReadableFile = async (
  db: LobeChatDatabase,
  reader: string,
  id: string,
  workspaceId?: string | null,
) => {
  const file = await FileModel.getFileById(db, id);
  if (!file || (workspaceId && workspaceId !== file.workspaceId)) return;

  try {
    if (file.workspaceId) {
      const membership = await new WorkspaceMemberModel(db, reader).getMember(
        file.workspaceId,
        reader,
      );
      if (!membership || !(await new FileModel(db, reader, file.workspaceId).findById(id))) return;
      await assertFileNotInRestrictedKnowledgeBase(
        { serverDB: db, userId: reader, workspaceId: file.workspaceId },
        id,
      );
    } else {
      const grants = await resolveEnterpriseContentScopes({ serverDB: db, userId: reader }, [id]);
      if (file.userId !== reader && grants.get(id) !== file.userId) return;
    }
  } catch (error) {
    if (
      error instanceof TRPCError &&
      ['NOT_FOUND', 'FORBIDDEN', 'UNAUTHORIZED'].includes(error.code)
    )
      return;
    throw error;
  }

  return file;
};
