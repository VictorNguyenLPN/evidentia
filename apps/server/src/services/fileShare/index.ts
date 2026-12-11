import { fileSharePath } from '@lobechat/utils/fileShare';
import { TRPCError } from '@trpc/server';

import { FileModel } from '@/database/models/file';
import { FileShareModel } from '@/database/models/fileShare';
import type { LobeChatDatabase } from '@/database/types';
import { resolveEnterpriseContentScopes } from '@/server/services/enterpriseKnowledge/contentAccess';

export const getShareableFile = async (db: LobeChatDatabase, ownerId: string, fileId: string) => {
  const file = await new FileModel(db, ownerId).findById(fileId);
  if (!file?.url || file.url.startsWith('internal://'))
    throw new TRPCError({ code: 'NOT_FOUND', message: 'File not found' });

  // A file shared by link must be readable outside enterprise access policies.
  await resolveEnterpriseContentScopes({ serverDB: db }, [fileId]);
  return file;
};

export const getPublicFileShare = async (db: LobeChatDatabase, shareId: string) => {
  const share = await FileShareModel.findByShareId(db, shareId);
  if (share?.visibility !== 'link')
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Share not found' });

  const file = await getShareableFile(db, share.ownerId, share.fileId);
  const previewUrl = fileSharePath(shareId);
  return { downloadUrl: `${previewUrl}/download`, file, previewUrl, share };
};
