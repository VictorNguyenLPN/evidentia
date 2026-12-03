import { type LobeChatDatabase } from '@lobechat/database';

import { S3StaticFileImpl } from './s3';
import { type FileServiceImpl } from './types';

/**
 * Create file service module
 * Returns S3 file implementation for cloud storage
 */
export const createFileServiceModule = (db: LobeChatDatabase): FileServiceImpl => {
  return new S3StaticFileImpl(db);
};
