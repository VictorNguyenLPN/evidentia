import type { LobeChatDatabase } from '@lobechat/database';
import type { ModelRuntime } from '@lobechat/model-runtime';

import { initModelRuntimeFromDB } from '@/server/modules/ModelRuntime';
import { resolveEmbeddingServiceModel } from '@/server/services/systemAgent/serviceModels';

export const resolveFileEmbeddingModel = resolveEmbeddingServiceModel;

export const embedFileContent = async (
  db: LobeChatDatabase,
  userId: string,
  provider: string,
  workspaceId: string | undefined,
  payload: Parameters<ModelRuntime['embeddings']>[0],
  options: Parameters<ModelRuntime['embeddings']>[1],
) => {
  return (await initModelRuntimeFromDB(db, userId, provider, workspaceId)).embeddings(
    payload,
    options,
  );
};
