import { type linkReplicaEntity } from '@/libs/replica';
import { topicService } from '@/services/topic';
import { type ChatStore } from '@/store/chat';
import { topicMapKey, type TopicMapScope } from '@/store/chat/utils/topicMapKey';
import { type ChatTopic, type ChatTopicStatus } from '@/types/topic';

import {
  type PendingTopicStatusWrites,
  type PendingTopicStatusSource,
} from '../pendingStatusWrites';

const UNREAD_TOPIC_PREFETCH_LIMIT = 5;

export const reconcileFetchedTopicsImpl = (
  get: () => ChatStore,
  pendingTopicStatusWrites: PendingTopicStatusWrites,
  items: ChatTopic[],
  currentItems: ChatTopic[] | undefined,
  source: PendingTopicStatusSource,
): ChatTopic[] => {
  let next = pendingTopicStatusWrites.applyAll(items, source);

  const creatingTopicIds = get().creatingTopicIds;
  if (currentItems && currentItems.length > 0 && creatingTopicIds.length > 0) {
    const optimisticRows = currentItems.filter((item) => creatingTopicIds.includes(item.id));
    if (optimisticRows.length > 0) {
      const fetchedIds = new Set(next.map((item) => item.id));
      const surviving = optimisticRows.filter((item) => !fetchedIds.has(item.id));
      if (surviving.length > 0) next = [...surviving, ...next];
    }
  }

  return next;
};

/**
 * Warm the message cache for topics whose status just flipped to `unread` in
 * a fetched topic list.
 */
export const prefetchUnreadTopicMessages = (
  get: () => ChatStore,
  fetchedTopics: ChatTopic[],
  previousItems: ChatTopic[] | undefined,
  context: { agentId?: string | null; groupId?: string | null },
): void => {
  if (!context.agentId || context.groupId) return;

  const previousStatus = new Map(previousItems?.map((item) => [item.id, item.status]) ?? []);
  const flipped = fetchedTopics.filter(
    (item) => item.status === 'unread' && previousStatus.get(item.id) !== 'unread',
  );

  for (const topic of flipped.slice(0, UNREAD_TOPIC_PREFETCH_LIMIT)) {
    void get().prefetchMessages({
      agentId: context.agentId,
      scope: 'main',
      topicId: topic.id,
    });
  }
};

export const pinTopicStatusImpl = (
  get: () => ChatStore,
  pendingTopicStatusWrites: PendingTopicStatusWrites,
  params: {
    agentId?: string;
    groupId?: string;
    scope?: TopicMapScope;
    status: ChatTopicStatus;
    topicId: string;
  },
): void => {
  const { topicId, status, agentId, groupId, scope } = params;
  const state = get();
  const scopedAgentId = scope ? agentId : (agentId ?? state.activeAgentId);
  const scopedGroupId = scope ? groupId : (groupId ?? state.activeGroupId);
  const key = topicMapKey({
    agentId: scopedAgentId,
    groupId: scopedGroupId,
    scope,
  });
  const topic = state.topicDataMap[key]?.items?.find((t) => t.id === topicId);

  if (topic?.status === status) return;

  const patch: Partial<ChatTopic> =
    status === 'completed' ? { completedAt: new Date(), status } : { status };

  pendingTopicStatusWrites.pin(topicId, status);

  state.internal_dispatchTopic({
    type: 'updateTopic',
    id: topicId,
    value: patch,
    agentId,
    groupId,
    scope,
  });
};

export const updateTopicStatusImpl = async (
  get: () => ChatStore,
  pendingTopicStatusWrites: PendingTopicStatusWrites,
  pinTopicStatus: (params: {
    agentId?: string;
    groupId?: string;
    scope?: TopicMapScope;
    status: ChatTopicStatus;
    topicId: string;
  }) => void,
  params: {
    agentId?: string;
    force?: boolean;
    groupId?: string;
    scope?: TopicMapScope;
    status: ChatTopicStatus;
    topicId: string;
  },
): Promise<void> => {
  const { agentId, force, groupId, scope, status, topicId } = params;
  const state = get();
  const scopedAgentId = scope ? agentId : (agentId ?? state.activeAgentId);
  const scopedGroupId = scope ? groupId : (groupId ?? state.activeGroupId);
  const key = topicMapKey({
    agentId: scopedAgentId,
    groupId: scopedGroupId,
    scope,
  });
  const topic = state.topicDataMap[key]?.items?.find((t) => t.id === topicId);

  if (!force && topic?.status === status) return;

  pinTopicStatus(params);

  const patch: Partial<ChatTopic> =
    status === 'completed' ? { completedAt: new Date(), status } : { status };

  await topicService.updateTopic(topicId, patch).catch((err) => {
    console.error('[updateTopicStatus] persist failed:', err);
    pendingTopicStatusWrites.drop(topicId);
  });
};

export const settleTopicReadImpl = (
  pendingTopicStatusWrites: PendingTopicStatusWrites,
  topicEntity: ReturnType<typeof linkReplicaEntity<ChatTopic>>,
  params: { status?: ChatTopicStatus; topicId: string },
) => {
  const { status = 'active', topicId } = params;
  if (!pendingTopicStatusWrites.settle(topicId, 'unread')) return;

  topicEntity.update(topicId, (topic) =>
    topic.status === 'unread' ? { ...topic, status } : topic,
  );
};
