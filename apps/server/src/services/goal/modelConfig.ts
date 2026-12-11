import type { GoalConfig, ProviderConfig } from '@lobechat/types';
import { TRPCError } from '@trpc/server';

import { AiInfraRepos } from '@/database/repositories/aiInfra';
import type { LobeChatDatabase } from '@/database/types';
import { getServerGlobalConfig } from '@/server/globalConfig';
import { resolveProviderRelay } from '@/server/modules/AgentRuntime/llmRelay/resolveLlmExecutionSite';
import { getUserScopedAiProviderRuntimeState } from '@/server/services/aiProviderAccess';
import { resolveScopedServiceModel } from '@/server/services/systemAgent/serviceModels';

/** Goal planning follows Orchestrator. Saved goal pins are read for legacy settings. */
export const resolveGoalModelConfig = async (
  db: LobeChatDatabase,
  userId: string,
  goalConfig?: GoalConfig | null,
  workspaceId?: string,
) => {
  const override =
    goalConfig?.model && goalConfig.provider
      ? { model: goalConfig.model, provider: goalConfig.provider }
      : undefined;
  return resolveScopedServiceModel(db, userId, 'orchestrator', workspaceId, override);
};

/**
 * The goal's own pick for its Tasks, as Task config. Empty when the goal has
 * none, so a new Task takes its executor's model as usual.
 */
export const goalTaskModelOverride = (config?: GoalConfig | null) => ({
  ...(config?.taskModel && { model: config.taskModel }),
  ...(config?.taskProvider && { provider: config.taskProvider }),
});

/**
 * Refuse a model the goal could not run on. Its planning and Tasks run as the
 * goal's owner, so the pick must be among the models the owner's picker would
 * offer — not merely the caller's, such as a Workspace admin editing a
 * member's goal. Planning also advances in the background with no device
 * attached, so it cannot use a provider only the owner's device reaches.
 */
export const assertGoalModelRunnable = async (
  db: LobeChatDatabase,
  owner: { userId: string; workspaceId?: string | null },
  slot: 'planning' | 'task',
  { model, provider }: { model: string; provider: string },
) => {
  const workspaceId = owner.workspaceId ?? undefined;
  const { aiProvider } = await getServerGlobalConfig();
  const repos = new AiInfraRepos(
    db,
    owner.userId,
    aiProvider as Record<string, ProviderConfig>,
    workspaceId,
  );
  const { enabledAiModels } = await getUserScopedAiProviderRuntimeState(owner.userId, () =>
    repos.getAiProviderRuntimeState(),
  );
  if (!enabledAiModels.some((item) => item.id === model && item.providerId === provider))
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: "This model is not available to the goal's owner",
    });

  if (
    slot === 'planning' &&
    (await resolveProviderRelay({ db, provider, userId: owner.userId, workspaceId }))
  )
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'This provider runs only on a device, which background goal planning cannot reach',
    });
};
