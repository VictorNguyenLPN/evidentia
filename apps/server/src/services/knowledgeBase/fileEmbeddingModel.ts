import { getEmbeddingModelKey } from '@lobechat/const';
import type { LobeChatDatabase } from '@lobechat/database';
import type { ModelRuntime } from '@lobechat/model-runtime';

import { isPersonalChatRoute } from '@/const/personalChatApi';
import { initModelRuntimeFromDB } from '@/server/modules/ModelRuntime';
import {
  resolvePersonalTaskModel,
  runPersonalTask,
} from '@/server/services/personalChatApi/runtime';
import { resolveEmbeddingServiceModel } from '@/server/services/systemAgent/serviceModels';

export const resolveFileEmbeddingModel = async (
  db: LobeChatDatabase,
  userId: string,
  workspaceId?: string,
  allowPersonal = false,
) => {
  const personal = allowPersonal
    ? await resolvePersonalTaskModel(db, userId, 'embedding', workspaceId)
    : null;
  if (!personal) return resolveEmbeddingServiceModel(db, userId, workspaceId);
  const { model, provider, vendor } = personal;
  return {
    key: getEmbeddingModelKey({ model, provider: `personal:${vendor}` }),
    legacy: false,
    model,
    provider,
  };
};

export const embedFileContent = async (
  db: LobeChatDatabase,
  userId: string,
  provider: string,
  workspaceId: string | undefined,
  payload: Parameters<ModelRuntime['embeddings']>[0],
  options: Parameters<ModelRuntime['embeddings']>[1],
) => {
  if (isPersonalChatRoute(provider)) {
    return runPersonalTask(
      db,
      userId,
      'embedding',
      { model: payload.model, provider },
      (runtime) => runtime.embeddings(payload, options),
      workspaceId,
    );
  }
  return (await initModelRuntimeFromDB(db, userId, provider, workspaceId)).embeddings(
    payload,
    options,
  );
};
