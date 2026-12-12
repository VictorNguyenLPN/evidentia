import type {
  ServiceModelRecommendations,
  ServiceModelRef,
  ServiceModelRole,
  ServiceModels,
  UserSettings,
} from '@lobechat/types';
import type { PartialDeep } from 'type-fest';

export const MANAGED_PROVIDER_ID = 'evidentia';

export const RECOMMENDED_SERVICE_MODELS = {
  auditor: { model: 'gemini-3.8-flash', provider: 'google' },
  decision: { model: 'typesafe/jev-1.13', provider: 'openrouter' },
  embedding: { model: 'gemini-embedding-2', provider: 'google' },
  executor: { model: 'gemini-3.8-flash', provider: 'google' },
  flash: { model: 'gemini-3.1-flash-lite', provider: 'google' },
  llm: { model: 'gemini-3.8-flash', provider: 'google' },
  orchestrator: { model: 'gemini-3.1-pro-preview', provider: 'google' },
} satisfies ServiceModels;

export const getServiceModelRecommendation = (
  role: ServiceModelRole,
  recommendations?: ServiceModelRecommendations,
): ServiceModelRef => {
  const model = recommendations?.[role];
  return model ? { model, provider: MANAGED_PROVIDER_ID } : RECOMMENDED_SERVICE_MODELS[role];
};

type LegacySettings = Pick<PartialDeep<UserSettings>, 'defaultAgent' | 'systemAgent'>;

const asModelRef = (candidate?: Partial<ServiceModelRef> | null): ServiceModelRef | undefined =>
  candidate?.model && candidate.provider
    ? { model: candidate.model, provider: candidate.provider }
    : undefined;

export const getServiceModelSelection = (role: ServiceModelRole, settings?: LegacySettings) => {
  const roles = settings?.systemAgent?.roles;
  return role === 'llm' && roles?.llm === undefined ? roles?.executor : roles?.[role];
};

export const resolveServiceModel = (
  role: ServiceModelRole,
  settings?: LegacySettings,
  legacyFileEmbedding?: ServiceModelRef,
  recommendation = RECOMMENDED_SERVICE_MODELS[role],
): ServiceModelRef => {
  const config = settings?.systemAgent;
  const choice = getServiceModelSelection(role, settings);
  // Null is an explicit reset. Missing means a pre-role settings record.
  if (choice === null) return recommendation;
  const model = asModelRef(choice);
  if (model) return model;

  const legacy = {
    auditor: asModelRef(config?.verify) ?? config?.tiers?.verify,
    decision: config?.channelRouting,
    embedding: asModelRef(config?.fileEmbedding) ?? legacyFileEmbedding,
    executor: settings?.defaultAgent?.config,
    flash: asModelRef(config?.tiers?.flash) ?? config?.topic,
    llm: settings?.defaultAgent?.config,
    orchestrator: asModelRef(config?.goal) ?? config?.tiers?.main,
  };
  return asModelRef(legacy[role]) ?? recommendation;
};

export const getEmbeddingModelKey = ({ model, provider }: ServiceModelRef): string =>
  JSON.stringify([provider, model]);
