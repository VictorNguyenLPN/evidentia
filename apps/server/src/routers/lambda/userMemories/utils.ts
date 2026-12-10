import { type LobeChatDatabase } from '@lobechat/database';

import { FtsSearchCandidateError } from '@/database/repositories/ftsSearch';
import { initModelRuntimeFromDB } from '@/server/modules/ModelRuntime';
import { resolveEmbeddingServiceModel } from '@/server/services/systemAgent/serviceModels';

export const getEmbeddingRuntime = async (serverDB: LobeChatDatabase, userId: string) => {
  const {
    key,
    model: embeddingModel,
    provider,
  } = await resolveEmbeddingServiceModel(serverDB, userId);
  // Read user's provider config from database
  const agentRuntime = await initModelRuntimeFromDB(serverDB, userId, provider);

  return { agentRuntime, embeddingModel, key };
};

/** Candidate-provider outages must not be converted into successful empty memory responses. */
export const rethrowCandidateSearchError = (error: unknown) => {
  if (error instanceof FtsSearchCandidateError) throw error;
};
