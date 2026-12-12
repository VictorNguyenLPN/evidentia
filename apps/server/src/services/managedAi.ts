import { BRANDING_NAME } from '@lobechat/business-const';
import { MANAGED_PROVIDER_ID } from '@lobechat/const';
import type { ProviderConfig } from '@lobechat/types';
import { sql } from 'drizzle-orm';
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

const withProviderOrder = <T>(db: LobeChatDatabase, write: (tx: LobeChatDatabase) => Promise<T>) =>
  db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('evidentia.managed-provider-order'))`,
    );
    return write(tx);
  });

export const setManagedProviderEnabled = (db: LobeChatDatabase, id: string, enabled: boolean) =>
  withProviderOrder(db, async (tx) => {
    const repo = await getManagedAiInfra(tx);
    if (!enabled) {
      await repo.aiProviderModel.toggleProviderEnabled(id, false);
      return [{ id, sort: null }];
    }

    const providers = (await repo.getAiProviderList())
      .filter((provider) => provider.enabled && isEvidentiaModelProvider(provider))
      .sort((a, b) => (a.sort ?? Infinity) - (b.sort ?? Infinity));
    const current = providers.find((provider) => provider.id === id);
    if (current) return [{ id, sort: current.sort ?? null }];

    const changed = providers.flatMap((provider, sort) =>
      sort === provider.sort ? [] : [{ id: provider.id, sort }],
    );
    await repo.aiProviderModel.updateOrder(changed);
    const sort = providers.length;
    await repo.aiProviderModel.toggleProviderEnabled(id, true, sort);
    return [...changed, { id, sort }];
  });

export const updateManagedProviderOrder = (
  db: LobeChatDatabase,
  order: { id: string; sort: number }[],
) =>
  withProviderOrder(db, async (tx) => {
    const repo = await getManagedAiInfra(tx);
    const enabledIds = new Set(
      (await repo.getAiProviderList())
        .filter((provider) => provider.enabled && isEvidentiaModelProvider(provider))
        .map(({ id }) => id),
    );
    await repo.aiProviderModel.updateOrder(order.filter(({ id }) => enabledIds.has(id)));
  });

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
