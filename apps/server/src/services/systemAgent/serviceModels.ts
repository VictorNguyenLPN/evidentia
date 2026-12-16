import {
  DEFAULT_FILE_EMBEDDING_MODEL_ITEM,
  getEmbeddingModelKey,
  getServiceModelRecommendation,
  getServiceModelSelection,
  MANAGED_PROVIDER_ID,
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

import { isPersonalChatRoute } from '@/const/personalChatApi';
import { UserModel } from '@/database/models/user';
import { WorkspaceModel } from '@/database/models/workspace';
import {
  readServiceModelRecommendations,
  writeServiceModelRecommendation,
} from '@/database/repositories/aiInfra/serviceModelRecommendations';
import type { LobeChatDatabase } from '@/database/types';
import { normalizeWorkspaceId } from '@/database/utils/workspace';
import { getServerDefaultFilesConfig } from '@/server/globalConfig';
import { findManagedModel, getManagedProviderCatalog } from '@/server/services/managedAi';

export const assertAvailableChatLlm = async (
  db: LobeChatDatabase,
  _scope: { userId: string; workspaceId?: string | null },
  ref: ServiceModelRef,
) => {
  const { models } = await getManagedProviderCatalog(db);
  if (
    !findManagedModel(
      models.filter(({ id, type }) => id === ref.model && type === 'chat'),
      MANAGED_PROVIDER_ID,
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

const supportsRole = (model: EnabledAiModel, role: ServiceModelRole) => {
  if (role === 'embedding') return model.type === 'embedding';
  if (role === 'decision')
    return (
      model.type === 'decision' ||
      (model.type === 'chat' && model.abilities?.structuredOutput === true)
    );
  return model.type === 'chat' && (role !== 'auditor' || model.abilities?.vision === true);
};

const resolveManagedSelection = (
  models: EnabledAiModel[],
  role: ServiceModelRole,
  ref: ServiceModelRef,
): ServiceModelRef | undefined => {
  const model = findManagedModel(
    models.filter((model) => model.id === ref.model && supportsRole(model, role)),
    ref.provider,
  );
  return model && { model: model.id, provider: model.providerId };
};

const firstAvailableModel = (models: EnabledAiModel[], role: ServiceModelRole) =>
  models
    .filter((model) => supportsRole(model, role))
    .toSorted((a, b) => a.id.localeCompare(b.id) || a.providerId.localeCompare(b.providerId))[0];

export const getServiceModelRecommendationSettings = async (db: LobeChatDatabase) => {
  const [recommendations, { models, providers }] = await Promise.all([
    readServiceModelRecommendations(db),
    getManagedProviderCatalog(db),
  ]);
  const providerNames = new Map(providers.map(({ id, name }) => [id, name]));
  return {
    roles: EVIDENTIA_SERVICE_MODEL_ROLES.map((role) => {
      const saved = recommendations[role];
      const preferred =
        saved ??
        (role === 'embedding'
          ? (getServerDefaultFilesConfig().embeddingModel ?? DEFAULT_FILE_EMBEDDING_MODEL_ITEM)
          : getServiceModelRecommendation(role));
      const fallback =
        !saved && role !== 'embedding' ? firstAvailableModel(models, role) : undefined;
      const effective =
        resolveManagedSelection(models, role, preferred) ??
        (fallback ? { model: fallback.id, provider: fallback.providerId } : null);
      return {
        effective,
        options: models
          .filter((model) => supportsRole(model, role))
          .map(({ displayName, id, providerId }) => ({
            model: id,
            name: displayName || id,
            provider: providerId,
            providerName: providerNames.get(providerId) || providerId,
          })),
        role,
        selection: (saved && (resolveManagedSelection(models, role, saved) ?? saved)) ?? null,
      };
    }),
  };
};

export const setServiceModelRecommendation = async (
  db: LobeChatDatabase,
  role: (typeof EVIDENTIA_SERVICE_MODEL_ROLES)[number],
  selection: ServiceModelRef | null,
) => {
  if (!selection) return writeServiceModelRecommendation(db, role, null);

  const { models } = await getManagedProviderCatalog(db);
  const resolved = resolveManagedSelection(models, role, selection);
  if (!resolved) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Select an enabled provider and model for ${role}`,
    });
  }
  await writeServiceModelRecommendation(db, role, resolved);
};

export const getActiveServiceModelRecommendations = async (
  db: LobeChatDatabase,
): Promise<ServiceModelRecommendations> => {
  const [recommendations, { models }] = await Promise.all([
    readServiceModelRecommendations(db),
    getManagedProviderCatalog(db),
  ]);
  return Object.fromEntries(
    EVIDENTIA_SERVICE_MODEL_ROLES.flatMap((role) => {
      const saved = recommendations[role];
      if (saved) return [[role, resolveManagedSelection(models, role, saved) ?? saved]];
      if (role !== 'llm') return [];
      const preferred = resolveManagedSelection(models, role, getServiceModelRecommendation(role));
      const fallback = firstAvailableModel(models, role);
      const selection =
        preferred ?? (fallback && { model: fallback.id, provider: MANAGED_PROVIDER_ID });
      return selection ? [[role, selection]] : [];
    }),
  );
};

const resolveAvailableServiceModel = async (
  db: LobeChatDatabase,
  role: ServiceModelRole,
  settings: PartialDeep<UserSettings> | undefined,
  legacyOverride?: ServiceModelRef,
) => {
  const [{ models }, recommendations] = await Promise.all([
    getManagedProviderCatalog(db),
    readServiceModelRecommendations(db),
  ]);
  const stored = getServiceModelSelection(role, settings);
  const recommendation = getServiceModelRecommendation(role, recommendations);
  const preferred =
    legacyOverride && stored === undefined
      ? legacyOverride
      : resolveServiceModel(role, settings, undefined, recommendation);
  const selected = resolveManagedSelection(
    models,
    role,
    stored ? { model: preferred.model, provider: MANAGED_PROVIDER_ID } : preferred,
  );
  if (selected) return { preferred, selected };
  if (stored && isPersonalChatRoute(stored.provider)) {
    const system =
      resolveManagedSelection(models, role, recommendation) ?? firstAvailableModel(models, role);
    if (system)
      return {
        preferred: recommendation,
        selected: 'id' in system ? { model: system.id, provider: system.providerId } : system,
      };
  }

  const defaultRef = getServiceModelRecommendation(role);
  if (
    role !== 'decision' &&
    (stored ||
      recommendations[role] ||
      preferred.model !== defaultRef.model ||
      preferred.provider !== defaultRef.provider)
  ) {
    return { preferred, selected: preferred };
  }

  // Use a supported default for automatic decisions and unconfigured roles.
  const fallback = firstAvailableModel(models, role);
  return {
    preferred,
    selected: fallback && { model: fallback.id, provider: fallback.providerId },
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
  roles: ServiceModelSelection,
): Promise<ServiceModelSelection> => {
  const choices = SERVICE_MODEL_ROLES.flatMap((role) => {
    const ref = roles[role];
    return ref ? [{ ref, role }] : [];
  });
  if (!choices.length) return roles;
  const { models } = await getManagedProviderCatalog(db);
  const validated = { ...roles };
  for (const { ref, role } of choices) {
    const choice = { model: ref.model, provider: MANAGED_PROVIDER_ID };
    if (!resolveManagedSelection(models, role, choice)) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: `Select an enabled model for ${role}` });
    }
    validated[role] = choice;
  }
  return validated;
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
  const [{ models }, recommendations] = await Promise.all([
    getManagedProviderCatalog(db),
    readServiceModelRecommendations(db),
  ]);
  const recommended = recommendations.embedding;
  const hasLegacyPick = !!(filePick?.model && filePick.provider);
  const ref =
    !isLegacy || hasLegacyPick || recommended
      ? resolveServiceModel(
          'embedding',
          settings,
          undefined,
          getServiceModelRecommendation('embedding', recommendations),
        )
      : (getServerDefaultFilesConfig().embeddingModel ?? DEFAULT_FILE_EMBEDDING_MODEL_ITEM);
  const activeRef = resolveManagedSelection(models, 'embedding', ref) ?? ref;
  const followsAdmin = recommended && !hasLegacyPick;
  return { ...activeRef, key: getEmbeddingModelKey(activeRef), legacy: isLegacy && !followsAdmin };
};
