import {
  DEFAULT_FILE_EMBEDDING_MODEL_ITEM,
  getEmbeddingModelKey,
  getServiceModelRecommendation,
  getServiceModelSelection,
  resolveServiceModel,
} from '@lobechat/const';
import {
  EVIDENTIA_SERVICE_MODEL_ROLES,
  SERVICE_MODEL_ROLES,
  type ServiceModelRecommendations,
  type ServiceModelRef,
  type ServiceModelRole,
  type ServiceModelSelection,
  type UserSettings,
} from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import type { EnabledAiModel } from 'model-bank';
import type { PartialDeep } from 'type-fest';

import { UserModel } from '@/database/models/user';
import { WorkspaceModel } from '@/database/models/workspace';
import {
  readServiceModelRecommendations,
  writeServiceModelRecommendation,
} from '@/database/repositories/aiInfra/serviceModelRecommendations';
import type { LobeChatDatabase } from '@/database/types';
import { normalizeWorkspaceId } from '@/database/utils/workspace';
import { getServerDefaultFilesConfig } from '@/server/globalConfig';
import {
  getManagedModelCatalog,
  getManagedModelRoutes,
  MANAGED_PROVIDER_ID,
} from '@/server/services/managedAi';

export const assertAvailableChatLlm = async (
  db: LobeChatDatabase,
  _scope: { userId: string; workspaceId?: string | null },
  ref: ServiceModelRef,
) => {
  const models = await getManagedModelCatalog(db);
  if (!models.some((model) => model.id === ref.model && model.type === 'chat')) {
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

const supportsRole = (model: EnabledAiModel, role: ServiceModelRole) => {
  if (role === 'embedding') return model.type === 'embedding';
  if (role === 'decision')
    return (
      model.type === 'decision' ||
      (model.type === 'chat' && model.abilities?.structuredOutput === true)
    );
  return model.type === 'chat' && (role !== 'auditor' || model.abilities?.vision === true);
};

const isAvailableRecommendation = (
  models: EnabledAiModel[],
  role: ServiceModelRole,
  model?: string,
) => models.some((candidate) => candidate.id === model && supportsRole(candidate, role));

export const getServiceModelRecommendationSettings = async (db: LobeChatDatabase) => {
  const [recommendations, models] = await Promise.all([
    readServiceModelRecommendations(db),
    getManagedModelCatalog(db),
  ]);
  return {
    roles: EVIDENTIA_SERVICE_MODEL_ROLES.map((role) => ({
      model: recommendations[role] ?? null,
      options: models
        .filter((model) => supportsRole(model, role))
        .map(({ displayName, id }) => ({ id, name: displayName || id })),
      role,
    })),
  };
};

export const setServiceModelRecommendation = async (
  db: LobeChatDatabase,
  role: (typeof EVIDENTIA_SERVICE_MODEL_ROLES)[number],
  model: string | null,
) => {
  if (model !== null) {
    const models = await getManagedModelCatalog(db);
    if (!isAvailableRecommendation(models, role, model)) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid model for ${role}` });
    }
  }
  await writeServiceModelRecommendation(db, role, model);
};

export const getActiveServiceModelRecommendations = async (
  db: LobeChatDatabase,
): Promise<ServiceModelRecommendations> => {
  const recommendations = await readServiceModelRecommendations(db);
  if (!Object.keys(recommendations).length) return recommendations;
  const models = await getManagedModelCatalog(db);
  return Object.fromEntries(
    EVIDENTIA_SERVICE_MODEL_ROLES.flatMap((role) => {
      const model = recommendations[role];
      return isAvailableRecommendation(models, role, model) ? [[role, model]] : [];
    }),
  );
};

const resolveAvailableServiceModel = async (
  db: LobeChatDatabase,
  role: ServiceModelRole,
  settings: PartialDeep<UserSettings> | undefined,
  legacyOverride?: ServiceModelRef,
) => {
  const [catalog, recommendations] = await Promise.all([
    getManagedModelCatalog(db),
    readServiceModelRecommendations(db),
  ]);
  const models = catalog.filter((model) => supportsRole(model, role));
  const configured = models.find(({ id }) => id === recommendations[role]);
  const recommendation = getServiceModelRecommendation(
    role,
    configured ? recommendations : undefined,
  );
  const preferred =
    legacyOverride && getServiceModelSelection(role, settings) === undefined
      ? legacyOverride
      : resolveServiceModel(role, settings, undefined, recommendation);
  const model = models.find(({ id }) => id === preferred.model) ?? configured ?? models[0];
  return {
    preferred: { model: preferred.model, provider: MANAGED_PROVIDER_ID },
    selected: model ? { model: model.id, provider: MANAGED_PROVIDER_ID } : undefined,
  };
};

export const resolveConfiguredServiceModel = async (
  db: LobeChatDatabase,
  userId: string,
  role: ServiceModelRole,
  workspaceId?: string,
) => {
  const settings = await loadServiceModelSettings(db, userId, workspaceId);
  return (await resolveAvailableServiceModel(db, role, settings)).selected;
};

export const resolveScopedServiceModel = async (
  db: LobeChatDatabase,
  userId: string,
  role: ServiceModelRole,
  workspaceId?: string,
  legacyOverride?: ServiceModelRef,
) => {
  const settings = await loadServiceModelSettings(db, userId, workspaceId);
  const { preferred, selected } = await resolveAvailableServiceModel(
    db,
    role,
    settings,
    legacyOverride,
  );
  return selected ?? preferred;
};

export const validateServiceModelRoles = async (
  db: LobeChatDatabase,
  _userId: string,
  roles: ServiceModelSelection,
  _workspaceId?: string,
): Promise<void> => {
  const choices = SERVICE_MODEL_ROLES.flatMap((role) => {
    const ref = roles[role];
    return ref ? [{ ref, role }] : [];
  });
  if (!choices.length) return;
  const models = await getManagedModelCatalog(db);
  for (const { ref, role } of choices) {
    if (!isAvailableRecommendation(models, role, ref.model)) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid model for ${role}` });
    }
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
  const [routes, recommendations] = await Promise.all([
    getManagedModelRoutes(db),
    readServiceModelRecommendations(db),
  ]);
  const recommendedModel = routes
    .get(recommendations.embedding ?? '')
    ?.find(({ type }) => type === 'embedding');
  const hasLegacyPick = !!(filePick?.model && filePick.provider);
  const ref =
    !isLegacy || hasLegacyPick || recommendedModel
      ? resolveServiceModel(
          'embedding',
          settings,
          undefined,
          getServiceModelRecommendation(
            'embedding',
            recommendedModel ? recommendations : undefined,
          ),
        )
      : (getServerDefaultFilesConfig().embeddingModel ?? DEFAULT_FILE_EMBEDDING_MODEL_ITEM);
  const selected =
    routes.get(ref.model)?.find(({ type }) => type === 'embedding') ??
    recommendedModel ??
    [...routes.values()].flat().find(({ type }) => type === 'embedding');
  const activeRef = selected ? { model: selected.id, provider: selected.providerId } : ref;
  const followsAdmin = recommendedModel && selected === recommendedModel && !hasLegacyPick;
  return { ...activeRef, key: getEmbeddingModelKey(activeRef), legacy: isLegacy && !followsAdmin };
};
