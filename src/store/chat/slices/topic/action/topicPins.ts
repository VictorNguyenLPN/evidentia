import {
  type ChatTopicMetadata,
  type HeterogeneousReasoningEffort,
  type HeterogeneousSpeedMode,
} from '@lobechat/types';
import { toast } from '@lobehub/ui';
import { t } from 'i18next';
import type { AiModelReasoningConfig } from 'model-bank';

import { topicService } from '@/services/topic';
import { getAiInfraStoreState } from '@/store/aiInfra';
import { aiModelSelectors } from '@/store/aiInfra/slices/aiModel/selectors';
import { type ChatStore } from '@/store/chat';
import { topicMapKey } from '@/store/chat/utils/topicMapKey';

import { topicSelectors } from '../selectors';
import { n, type TopicSetter } from './types';

/** Local rollback must survive an offline refresh and preserve the original write failure. */
const recoverTopicPinWrite = async (
  get: () => ChatStore,
  containerKey: string | undefined,
  error: unknown,
): Promise<never> => {
  toast.error(t('reasoningEffort.updateFailed', { ns: 'chat' }));
  try {
    await get().refreshTopic(containerKey);
  } catch (refreshError) {
    console.error('[topicPin] Failed to revalidate after rollback:', refreshError);
  }
  throw error;
};

/**
 * Serialize the full optimistic write/RPC/refresh cycle so earlier selections cannot land last.
 */
const enqueueTopicEffortWrite = async (
  set: TopicSetter,
  topicEffortWrites: Map<string, Promise<void>>,
  id: string,
  write: () => Promise<void>,
): Promise<void> => {
  const previous = topicEffortWrites.get(id);
  /** Failures already revalidate and toast; a rejected write must not poison the next selection. */
  const pending = (previous ? previous.catch(() => {}) : Promise.resolve()).then(write);
  topicEffortWrites.set(id, pending);
  set(
    (s) => ({
      topicEffortUpdatingIds: s.topicEffortUpdatingIds.includes(id)
        ? s.topicEffortUpdatingIds
        : [...s.topicEffortUpdatingIds, id],
    }),
    false,
    n('topicEffort/start'),
  );
  try {
    await pending;
  } finally {
    if (topicEffortWrites.get(id) === pending) {
      topicEffortWrites.delete(id);
      set(
        (s) => ({ topicEffortUpdatingIds: s.topicEffortUpdatingIds.filter((key) => key !== id) }),
        false,
        n('topicEffort/end'),
      );
    }
  }
};

/**
 * Model + pin land in one server write (`topic.updateTopicModel`) so a run or
 * a concurrent switch can never see the new model with the old model's pin.
 */
const writeTopicModelPin = async (
  get: () => ChatStore,
  id: string,
  value: {
    metadata?: Pick<ChatTopicMetadata, 'heteroEffort' | 'heteroSpeed' | 'reasoningConfig'>;
    model: string;
    provider: string;
  },
): Promise<void> => {
  const { activeAgentId, activeGroupId } = get();
  const containerKey =
    topicSelectors.getTopicContainerKeyById(id)(get()) ??
    topicMapKey({ agentId: activeAgentId, groupId: activeGroupId });
  const previous = topicSelectors.getTopicById(id)(get());
  const { reasoningConfig: _stale, ...rest } = previous?.metadata ?? {};
  get().internal_dispatchTopic({
    containerKey,
    id,
    type: 'updateTopic',
    value: {
      metadata: { ...rest, ...value.metadata },
      model: value.model,
      provider: value.provider,
    },
  });

  try {
    await topicService.updateTopicModel(id, value);
  } catch (error) {
    if (previous) {
      get().internal_dispatchTopic({
        containerKey,
        id,
        type: 'updateTopic',
        value: {
          model: previous.model,
          provider: previous.provider,
          metadata: previous.metadata,
        },
      });
    }
    await recoverTopicPinWrite(get, containerKey, error);
  }
  await get().refreshTopic(containerKey);
};

const writeTopicEffortPin = async (
  get: () => ChatStore,
  id: string,
  metadata: Pick<ChatTopicMetadata, 'heteroEffort' | 'heteroSpeed' | 'reasoningConfig'>,
): Promise<void> => {
  const { activeAgentId, activeGroupId } = get();
  const containerKey =
    topicSelectors.getTopicContainerKeyById(id)(get()) ??
    topicMapKey({ agentId: activeAgentId, groupId: activeGroupId });
  const previous = topicSelectors.getTopicById(id)(get());
  if (!previous) return;
  get().internal_dispatchTopic({
    containerKey,
    id,
    type: 'updateTopic',
    value: { metadata: { ...previous.metadata, ...metadata } },
  });
  try {
    await topicService.updateTopicMetadata(id, metadata);
  } catch (error) {
    if (previous) {
      get().internal_dispatchTopic({
        containerKey,
        id,
        type: 'updateTopic',
        value: { metadata: previous.metadata },
      });
    }
    await recoverTopicPinWrite(get, containerKey, error);
  }
  await get().refreshTopic(containerKey);
};

export const resolveTopicReasoningSnapshotImpl = async ({
  model,
  provider,
}: {
  model: string;
  provider: string;
}): Promise<AiModelReasoningConfig | undefined> => {
  const aiInfraStore = getAiInfraStoreState();
  if (!aiModelSelectors.isModelHasReasoningControls(model, provider)(aiInfraStore)) return;

  await aiInfraStore.ensureModelReasoningConfig(model, provider);
  return aiModelSelectors.modelReasoningConfig(model, provider)(getAiInfraStoreState()) ?? {};
};

export const updateTopicModelImpl = async (
  set: TopicSetter,
  get: () => ChatStore,
  topicEffortWrites: Map<string, Promise<void>>,
  id: string,
  { model, provider }: { model: string; provider: string },
): Promise<void> => {
  await enqueueTopicEffortWrite(set, topicEffortWrites, id, async () => {
    const reasoningConfig = await get().internal_resolveTopicReasoningSnapshot({
      model,
      provider,
    });
    await writeTopicModelPin(get, id, {
      metadata: reasoningConfig ? { reasoningConfig } : undefined,
      model,
      provider,
    });
  });
};

export const updateTopicReasoningConfigImpl = async (
  set: TopicSetter,
  get: () => ChatStore,
  topicEffortWrites: Map<string, Promise<void>>,
  id: string,
  patch: AiModelReasoningConfig,
  base?: AiModelReasoningConfig,
): Promise<void> => {
  await enqueueTopicEffortWrite(set, topicEffortWrites, id, async () => {
    const current = topicSelectors.getTopicById(id)(get())?.metadata?.reasoningConfig;
    await writeTopicEffortPin(get, id, {
      reasoningConfig: { ...(current ?? base), ...patch },
    });
  });
};

export const updateTopicHeteroEffortImpl = async (
  set: TopicSetter,
  get: () => ChatStore,
  topicEffortWrites: Map<string, Promise<void>>,
  id: string,
  effort: HeterogeneousReasoningEffort,
): Promise<void> => {
  await enqueueTopicEffortWrite(set, topicEffortWrites, id, () =>
    writeTopicEffortPin(get, id, { heteroEffort: effort }),
  );
};

export const updateTopicHeteroPinImpl = async (
  set: TopicSetter,
  get: () => ChatStore,
  topicEffortWrites: Map<string, Promise<void>>,
  id: string,
  {
    effort,
    model,
    provider,
    speed,
  }: {
    effort?: HeterogeneousReasoningEffort;
    model?: string;
    provider: string;
    speed?: HeterogeneousSpeedMode;
  },
): Promise<void> => {
  const metadata: Pick<ChatTopicMetadata, 'heteroEffort' | 'heteroSpeed'> = {
    ...(effort === undefined ? {} : { heteroEffort: effort }),
    ...(speed === undefined ? {} : { heteroSpeed: speed }),
  };
  const hasMetadata = Object.keys(metadata).length > 0;
  if (model === undefined && !hasMetadata) return;

  await enqueueTopicEffortWrite(set, topicEffortWrites, id, () =>
    model === undefined
      ? writeTopicEffortPin(get, id, metadata)
      : writeTopicModelPin(get, id, {
          metadata: hasMetadata ? metadata : undefined,
          model,
          provider,
        }),
  );
};
