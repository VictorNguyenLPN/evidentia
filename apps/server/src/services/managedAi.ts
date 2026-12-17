import { MANAGED_PROVIDER_ID } from '@lobechat/const';
import type { ProviderConfig } from '@lobechat/types';
import { eq, sql } from 'drizzle-orm';
import { type EnabledAiModel, isAiModelVisible } from 'model-bank';
import { isEvidentiaModelProvider } from 'model-bank/modelProvider';

import { AiInfraRepos } from '@/database/repositories/aiInfra';
import { managedAiSettings } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { getServerGlobalConfig } from '@/server/globalConfig';

export { MANAGED_PROVIDER_ID };

const MANAGED_AI_SETTINGS_ID = 1;

export const getManagedProviderRouting = async (db: LobeChatDatabase) => {
  const [settings] = await db
    .select({ enabled: managedAiSettings.providerRoutingEnabled })
    .from(managedAiSettings)
    .where(eq(managedAiSettings.id, MANAGED_AI_SETTINGS_ID));
  return settings ?? { enabled: false };
};

export const setManagedProviderRouting = async (db: LobeChatDatabase, enabled: boolean) => {
  await db
    .insert(managedAiSettings)
    .values({ id: MANAGED_AI_SETTINGS_ID, providerRoutingEnabled: enabled })
    .onConflictDoUpdate({
      set: { providerRoutingEnabled: enabled },
      target: managedAiSettings.id,
    });
};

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
      .sort((a, b) => (a.sort ?? Infinity) - (b.sort ?? Infinity) || a.id.localeCompare(b.id));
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

const getManagedProviderModels = async (db: LobeChatDatabase) => {
  const repo = await getManagedAiInfra(db);
  const [providerList, models] = await Promise.all([
    repo.getAiProviderList(),
    repo.getEnabledModels(),
  ]);
  const providers = providerList
    .filter((provider) => provider.enabled && isEvidentiaModelProvider(provider))
    .sort((a, b) => (a.sort ?? Infinity) - (b.sort ?? Infinity) || a.id.localeCompare(b.id));
  const providerIds = new Set(providers.map(({ id }) => id));
  return {
    models: models.filter((model) => providerIds.has(model.providerId) && isAiModelVisible(model)),
    providers,
  };
};

export const getManagedModelRoutes = async (db: LobeChatDatabase) => {
  const { models, providers } = await getManagedProviderModels(db);
  const providerOrder = new Map(providers.map(({ id }, index) => [id, index]));
  const routes = Map.groupBy(models, ({ id }) => id);
  for (const choices of routes.values()) {
    choices.sort((a, b) => providerOrder.get(a.providerId)! - providerOrder.get(b.providerId)!);
  }
  return routes;
};

export const findManagedModel = (candidates: EnabledAiModel[], provider: string) =>
  provider === MANAGED_PROVIDER_ID
    ? candidates[0]
    : candidates.find(({ providerId }) => providerId === provider);

export const selectManagedProviderCandidates = (
  choices: EnabledAiModel[],
  provider: string,
  routingEnabled: boolean,
) => {
  const selected = findManagedModel(choices, provider);
  const baseline = selected ?? choices[0];
  if (!baseline) return [];
  if (!routingEnabled || ['embedding', 'video', 'text2music'].includes(baseline.type)) {
    return selected ? [selected] : [];
  }
  return choices.filter(
    (choice) =>
      choice.type === baseline.type &&
      (['functionCall', 'structuredOutput', 'vision', 'imageOutput', 'audio'] as const).every(
        (ability) =>
          Boolean(choice.abilities?.[ability]) === Boolean(baseline.abilities?.[ability]),
      ),
  );
};

const publicModel = (model: EnabledAiModel) => {
  const { deploymentName: _deploymentName, ...config } = model.config ?? {};
  return { ...model, config, enabled: true };
};

export const getManagedProviderCatalog = async (db: LobeChatDatabase) => {
  const { models, providers } = await getManagedProviderModels(db);
  return {
    models: providers.flatMap(({ id }) =>
      models.filter(({ providerId }) => providerId === id).map(publicModel),
    ),
    providers: providers.map(({ id, logo, name, source }) => ({ id, logo, name, source })),
  };
};

export const getManagedModelCatalog = async (db: LobeChatDatabase) => {
  const routes = await getManagedModelRoutes(db);
  return Array.from(routes.values(), ([model]) => ({
    ...publicModel(model),
    providerId: MANAGED_PROVIDER_ID,
  }));
};

export const getManagedAiRuntimeState = async (db: LobeChatDatabase) => {
  const enabledAiModels = await getManagedModelCatalog(db);
  const provider = { id: MANAGED_PROVIDER_ID, name: 'Evidentia', source: 'custom' as const };
  const enabledAiProviders = enabledAiModels.length ? [provider] : [];
  const forType = (type: string) =>
    enabledAiModels.some((model) => model.type === type) ? [provider] : [];
  return {
    enabledAiModels,
    enabledAiProviders,
    enabledChatAiProviders: forType('chat'),
    enabledImageAiProviders: forType('image'),
    enabledVideoAiProviders: forType('video'),
    runtimeConfig: {},
  };
};
