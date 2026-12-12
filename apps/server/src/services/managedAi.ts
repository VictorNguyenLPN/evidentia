import { BRANDING_NAME } from '@lobechat/business-const';
import { MANAGED_PROVIDER_ID } from '@lobechat/const';
import type { ProviderConfig } from '@lobechat/types';
import { type EnabledAiModel, isAiModelVisible } from 'model-bank';
import { isEvidentiaModelProvider } from 'model-bank/modelProvider';

import { AiInfraRepos } from '@/database/repositories/aiInfra';
import type { LobeChatDatabase } from '@/database/types';
import { getServerGlobalConfig } from '@/server/globalConfig';

export { MANAGED_PROVIDER_ID };

export const getManagedAiInfra = async (db: LobeChatDatabase) => {
  const { aiProvider } = await getServerGlobalConfig();
  return new AiInfraRepos(db, null, aiProvider as Record<string, ProviderConfig>);
};

export const getManagedModelRoutes = async (db: LobeChatDatabase) => {
  const repo = await getManagedAiInfra(db);
  const [providerList, models] = await Promise.all([
    repo.getAiProviderList(),
    repo.getEnabledModels(),
  ]);
  const providerOrder = new Map(
    providerList
      .filter(isEvidentiaModelProvider)
      .sort((a, b) => (a.sort ?? Infinity) - (b.sort ?? Infinity))
      .map(({ id }, index) => [id, index]),
  );
  const routes = new Map<string, EnabledAiModel[]>();
  for (const model of models) {
    if (!providerOrder.has(model.providerId) || !isAiModelVisible(model)) continue;
    const choices = routes.get(model.id);
    if (choices) choices.push(model);
    else routes.set(model.id, [model]);
  }
  for (const choices of routes.values()) {
    choices.sort((a, b) => providerOrder.get(a.providerId)! - providerOrder.get(b.providerId)!);
  }
  return routes;
};

export const getManagedModelCatalog = async (db: LobeChatDatabase) => {
  const routes = await getManagedModelRoutes(db);
  return Array.from(routes.values(), ([model]) => {
    const { deploymentName: _deploymentName, ...config } = model.config ?? {};
    return { ...model, config, enabled: true, providerId: MANAGED_PROVIDER_ID };
  });
};

export const getManagedAiRuntimeState = async (db: LobeChatDatabase) => {
  const enabledAiModels = await getManagedModelCatalog(db);
  const provider = { id: MANAGED_PROVIDER_ID, name: BRANDING_NAME, source: 'custom' as const };
  const forType = (type: string) =>
    enabledAiModels.some((model) => model.type === type) ? [provider] : [];
  return {
    enabledAiModels,
    enabledAiProviders: enabledAiModels.length ? [provider] : [],
    enabledChatAiProviders: forType('chat'),
    enabledImageAiProviders: forType('image'),
    enabledVideoAiProviders: forType('video'),
    runtimeConfig: {
      [MANAGED_PROVIDER_ID]: { config: {}, fetchOnClient: false, keyVaults: {}, settings: {} },
    },
  };
};
