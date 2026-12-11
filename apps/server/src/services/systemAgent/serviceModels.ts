import {
  DEFAULT_FILE_EMBEDDING_MODEL_ITEM,
  getEmbeddingModelKey,
  getServiceModelSelection,
  RECOMMENDED_SERVICE_MODELS,
  resolveServiceModel,
} from '@lobechat/const';
import {
  type ProviderConfig,
  SERVICE_MODEL_ROLES,
  type ServiceModelRef,
  type ServiceModelRole,
  type ServiceModelSelection,
  type UserSettings,
} from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import type { PartialDeep } from 'type-fest';

import { UserModel } from '@/database/models/user';
import { WorkspaceModel } from '@/database/models/workspace';
import type { LobeChatDatabase } from '@/database/types';
import { normalizeWorkspaceId } from '@/database/utils/workspace';
import { getServerDefaultFilesConfig } from '@/server/globalConfig';

export const assertAvailableChatLlm = async (
  db: LobeChatDatabase,
  scope: { userId: string; workspaceId?: string | null },
  ref: ServiceModelRef,
) => {
  const [{ AiInfraRepos }, { getServerGlobalConfig }] = await Promise.all([
    import('@/database/repositories/aiInfra'),
    import('@/server/globalConfig'),
  ]);
  const { aiProvider } = await getServerGlobalConfig();
  const repos = new AiInfraRepos(
    db,
    scope.userId,
    aiProvider as Record<string, ProviderConfig>,
    scope.workspaceId ?? undefined,
  );
  const models = await repos.getEnabledModels();
  if (
    !models.some(
      (model) =>
        model.id === ref.model && model.providerId === ref.provider && model.type === 'chat',
    )
  ) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select an enabled chat model.' });
  }
};

export const getWorkspaceServiceModelRoles = async (
  db: LobeChatDatabase,
  userId: string,
  workspaceId: string,
) => {
  const settings = await new WorkspaceModel(db, userId).getSettings(workspaceId);
  return (settings as { serviceModelRoles?: ServiceModelSelection })?.serviceModelRoles ?? {};
};

const loadServiceModelSettings = async (
  db: LobeChatDatabase,
  userId: string,
  workspaceId?: string,
) => {
  const scope = normalizeWorkspaceId(workspaceId);
  if (scope)
    return { systemAgent: { roles: await getWorkspaceServiceModelRoles(db, userId, scope) } };
  return (await new UserModel(db, userId).getUserSettings()) as
    PartialDeep<UserSettings> | undefined;
};

export const resolveConfiguredServiceModel = async (
  db: LobeChatDatabase,
  userId: string,
  role: ServiceModelRole,
  workspaceId?: string,
) => {
  const settings = await loadServiceModelSettings(db, userId, workspaceId);
  if (getServiceModelSelection(role, settings) === undefined) return;
  return resolveServiceModel(role, settings);
};

export const resolveScopedServiceModel = async (
  db: LobeChatDatabase,
  userId: string,
  role: ServiceModelRole,
  workspaceId?: string,
  legacyOverride?: ServiceModelRef,
) => {
  const settings = await loadServiceModelSettings(db, userId, workspaceId);
  if (legacyOverride && getServiceModelSelection(role, settings) === undefined)
    return legacyOverride;
  return resolveServiceModel(role, settings);
};

export const validateServiceModelRoles = async (
  db: LobeChatDatabase,
  userId: string,
  roles: ServiceModelSelection,
  workspaceId?: string,
): Promise<void> => {
  const choices = SERVICE_MODEL_ROLES.flatMap((role) => {
    const ref = roles[role];
    const recommendation = RECOMMENDED_SERVICE_MODELS[role];
    return ref && (ref.model !== recommendation.model || ref.provider !== recommendation.provider)
      ? [{ ref, role }]
      : [];
  });
  if (!choices.length) return;

  const [{ AiInfraRepos }, { getServerGlobalConfig }] = await Promise.all([
    import('@/database/repositories/aiInfra'),
    import('@/server/globalConfig'),
  ]);
  const { aiProvider } = await getServerGlobalConfig();
  const repos = new AiInfraRepos(
    db,
    userId,
    aiProvider as Record<string, ProviderConfig>,
    workspaceId,
  );
  const providerLists = new Map(
    await Promise.all(
      [...new Set(choices.map(({ ref }) => ref.provider))].map(
        async (provider) => [provider, await repos.getAiProviderModelList(provider)] as const,
      ),
    ),
  );
  for (const { ref, role } of choices) {
    const models = providerLists.get(ref.provider);
    const model = models?.find(({ id }) => id === ref.model);
    let valid: boolean;
    switch (role) {
      case 'embedding': {
        valid = model?.type === 'embedding';
        break;
      }
      case 'decision': {
        const supportsDecision =
          model?.type === 'decision' ||
          (model?.type === 'chat' && model.abilities?.structuredOutput === true);
        valid = false;
        if (supportsDecision) {
          const { resolveProviderRelay } =
            await import('@/server/modules/AgentRuntime/llmRelay/resolveLlmExecutionSite');
          valid = !(await resolveProviderRelay({
            db,
            provider: ref.provider,
            userId,
            workspaceId,
          }));
        }
        break;
      }
      default: {
        valid = model?.type === 'chat' && (role !== 'auditor' || model.abilities?.vision === true);
      }
    }
    if (!valid) throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid model for ${role}` });
  }
};

/** Scope is shared for files and private for user memories. */
export const resolveEmbeddingServiceModel = async (
  db: LobeChatDatabase,
  userId: string,
  workspaceId?: string,
) => {
  const settings = await loadServiceModelSettings(db, userId, workspaceId);
  const isLegacy = settings?.systemAgent?.roles?.embedding === undefined;
  const filePick = settings?.systemAgent?.fileEmbedding;
  const ref =
    !isLegacy || (filePick?.model && filePick.provider)
      ? resolveServiceModel('embedding', settings)
      : (getServerDefaultFilesConfig().embeddingModel ?? DEFAULT_FILE_EMBEDDING_MODEL_ITEM);
  return { ...ref, key: getEmbeddingModelKey(ref), legacy: isLegacy };
};
