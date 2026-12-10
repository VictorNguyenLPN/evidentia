import type {
  ServiceModelRef,
  ServiceModelRole,
  ServiceModels,
  UserSettings,
} from '@lobechat/types';
import type { PartialDeep } from 'type-fest';

export const RECOMMENDED_SERVICE_MODELS = {
  auditor: { model: 'x-ai/grok-4.7', provider: 'openrouter' },
  embedding: { model: 'openai/text-embedding-3-small', provider: 'openrouter' },
  executor: { model: 'openai/gpt-6-luna', provider: 'openrouter' },
  flash: { model: 'anthropic/claude-haiku-5.5', provider: 'openrouter' },
  orchestrator: { model: 'openai/gpt-6-sol', provider: 'openrouter' },
} satisfies ServiceModels;

type LegacySettings = Pick<PartialDeep<UserSettings>, 'defaultAgent' | 'systemAgent'>;

const asModelRef = (candidate?: Partial<ServiceModelRef> | null): ServiceModelRef | undefined =>
  candidate?.model && candidate.provider
    ? { model: candidate.model, provider: candidate.provider }
    : undefined;

export const resolveServiceModel = (
  role: ServiceModelRole,
  settings?: LegacySettings,
  legacyFileEmbedding?: ServiceModelRef,
): ServiceModelRef => {
  const config = settings?.systemAgent;
  const choice = config?.roles?.[role];
  // Null is an explicit reset. Missing means a pre-role settings record.
  if (choice === null) return RECOMMENDED_SERVICE_MODELS[role];
  const model = asModelRef(choice);
  if (model) return model;

  const legacy = {
    auditor: asModelRef(config?.verify) ?? config?.tiers?.verify,
    embedding: asModelRef(config?.fileEmbedding) ?? legacyFileEmbedding,
    executor: settings?.defaultAgent?.config,
    flash: asModelRef(config?.tiers?.flash) ?? config?.topic,
    orchestrator: asModelRef(config?.goal) ?? config?.tiers?.main,
  };
  return asModelRef(legacy[role]) ?? RECOMMENDED_SERVICE_MODELS[role];
};

export const getEmbeddingModelKey = ({ model, provider }: ServiceModelRef): string =>
  JSON.stringify([provider, model]);
