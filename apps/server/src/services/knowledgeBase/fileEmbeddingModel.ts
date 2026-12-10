import type { LobeChatDatabase } from '@lobechat/database';

import { resolveEmbeddingServiceModel } from '@/server/services/systemAgent/serviceModels';

export const resolveFileEmbeddingModel = (
  db: LobeChatDatabase,
  userId: string,
  workspaceId?: string,
) => resolveEmbeddingServiceModel(db, userId, workspaceId);
