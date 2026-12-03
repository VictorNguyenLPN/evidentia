import { type ChatTopicMetadata, type UpdateTopicMetadataInput } from '@lobechat/types';
import { toast } from '@lobehub/ui';
import { t } from 'i18next';

import { mutate } from '@/libs/swr';
import { cronKeys } from '@/libs/swr/keys';
import type { TopicBatchDeleteScope } from '@/services/topic';
import { topicService } from '@/services/topic';
import { type ChatStore } from '@/store/chat';
import { snapshotAgentModel, snapshotAgentReasoning } from '@/store/chat/utils/snapshotAgentModel';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';
import { type ChatTopic, type CreateTopicParams } from '@/types/topic';

import { displayMessageSelectors } from '../../message/selectors';
import { topicSelectors } from '../selectors';
import {
  type CronTopicsGroupWithJobInfo,
  n,
  type RemoveUnstarredTopicOptions,
  type TopicSetter,
} from './types';

export const openNewTopicOrSaveTopicImpl = async (get: () => ChatStore): Promise<void> => {
  const { switchTopic, saveToTopic, refreshMessages, activeTopicId } = get();
  get().setPendingNewTopicDirectory();
  const hasTopic = !!activeTopicId;

  if (hasTopic) switchTopic(null);
  else {
    if (topicSelectors.isNewTopicSendInFlight(get())) return;

    await saveToTopic();
    refreshMessages();
  }
};

export const createTopicImpl = async (
  set: TopicSetter,
  get: () => ChatStore,
  sessionId?: string,
): Promise<string | undefined> => {
  const { activeAgentId, internal_createTopic } = get();

  const messages = displayMessageSelectors.activeDisplayMessages(get());

  set({ creatingTopic: true }, false, n('creatingTopic/start'));
  const targetSessionId = sessionId || activeAgentId;
  const modelSnapshot = snapshotAgentModel(targetSessionId);
  const reasoningSnapshot = await snapshotAgentReasoning(targetSessionId, modelSnapshot);
  const topicId = await internal_createTopic({
    ...modelSnapshot,
    ...(reasoningSnapshot ? { metadata: reasoningSnapshot } : {}),
    title: t('defaultTitle', { ns: 'topic' }),
    messages: messages.map((m) => m.id),
    sessionId: targetSessionId,
  });
  set({ creatingTopic: false }, false, n('creatingTopic/end'));

  return topicId;
};

export const saveToTopicImpl = async (
  get: () => ChatStore,
  sessionId?: string,
): Promise<string | undefined> => {
  const messages = displayMessageSelectors.activeDisplayMessages(get());
  if (messages.length === 0) return;

  const { activeAgentId, summaryTopicTitle, internal_createTopic } = get();
  const targetSessionId = sessionId || activeAgentId;

  const modelSnapshot = snapshotAgentModel(targetSessionId);
  const reasoningSnapshot = await snapshotAgentReasoning(targetSessionId, modelSnapshot);
  const topicId = await internal_createTopic({
    ...modelSnapshot,
    ...(reasoningSnapshot ? { metadata: reasoningSnapshot } : {}),
    title: t('defaultTitle', { ns: 'topic' }),
    messages: messages.map((m) => m.id),
    sessionId: targetSessionId,
  });

  void summaryTopicTitle(topicId, messages).catch((error) => {
    console.error('[saveToTopic] Failed to summarize topic title:', error);
  });

  return topicId;
};

export const duplicateTopicImpl = async (get: () => ChatStore, id: string): Promise<void> => {
  const { refreshTopic, switchTopic } = get();

  const topic = topicSelectors.getTopicById(id)(get());
  if (!topic) return;

  const newTitle = t('duplicateTitle', { ns: 'chat', title: topic?.title });

  const loadingToast = toast.loading(t('duplicateLoading', { ns: 'topic' }));

  const newTopicId = await topicService.cloneTopic(id, newTitle);
  await refreshTopic();
  loadingToast.close();
  toast.success(t('duplicateSuccess', { ns: 'topic' }));

  await switchTopic(newTopicId);
};

export const forkTopicImpl = async (
  get: () => ChatStore,
  messageId: string,
): Promise<string | undefined> => {
  const { activeTopicId, refreshTopic, switchTopic } = get();
  if (!activeTopicId) return;

  const topic = topicSelectors.getTopicById(activeTopicId)(get());

  const loadingToast = toast.loading(t('forkLoading', { ns: 'topic' }));

  try {
    const newTopicId = await topicService.forkTopic({
      id: activeTopicId,
      messageId,
      newTitle: t('forkTitle', { ns: 'topic', title: topic?.title ?? '' }),
    });

    await refreshTopic();
    await switchTopic(newTopicId);
    toast.success(t('forkSuccess', { ns: 'topic' }));

    return newTopicId;
  } catch (error) {
    console.error('[forkTopic] Failed to fork topic:', error);
    toast.error(t('forkFailed', { ns: 'topic' }));
  } finally {
    loadingToast.close();
  }
};

export const importTopicImpl = async (
  get: () => ChatStore,
  data: string,
): Promise<string | undefined> => {
  const { activeAgentId, activeGroupId, refreshTopic, switchTopic } = get();

  if (!activeAgentId) return;

  const loadingToast = toast.loading(t('importLoading', { ns: 'topic' }));

  try {
    const result = await topicService.importTopic({
      agentId: activeAgentId,
      data,
      groupId: activeGroupId,
    });

    await refreshTopic();
    loadingToast.close();
    toast.success(t('importSuccess', { count: result.messageCount, ns: 'topic' }));

    await switchTopic(result.topicId);

    return result.topicId;
  } catch (error) {
    loadingToast.close();
    toast.error(t('importError', { ns: 'topic' }));
    console.error('[importTopic] Failed:', error);
    return undefined;
  }
};

export const markTopicCompletedImpl = async (get: () => ChatStore, id: string): Promise<void> => {
  await get().internal_updateTopic(id, { completedAt: new Date(), status: 'completed' });
  if (get().activeTopicId === id) get().switchTopic(null);
};

export const unmarkTopicCompletedImpl = async (get: () => ChatStore, id: string): Promise<void> => {
  await get().internal_updateTopic(id, {
    completedAt: null,
    status: 'active',
  });
};

export const favoriteTopicImpl = async (
  get: () => ChatStore,
  id: string,
  favorite: boolean,
): Promise<void> => {
  const { activeAgentId } = get();
  await get().internal_updateTopic(id, { favorite });

  if (!activeAgentId) return;

  await mutate(
    cronKeys.topicsWithJobInfo(activeAgentId),
    (groups?: CronTopicsGroupWithJobInfo[]) => {
      if (!Array.isArray(groups)) return groups;

      let updated = false;
      const next = groups.map((group) => {
        let groupUpdated = false;
        const topics = Array.isArray(group.topics)
          ? group.topics.map((topic) => {
              if (topic.id !== id) return topic;
              if (topic.favorite === favorite) return topic;
              groupUpdated = true;
              updated = true;
              return { ...topic, favorite };
            })
          : [];

        return groupUpdated ? { ...group, topics } : group;
      });

      return updated ? next : groups;
    },
    { revalidate: false },
  );
};

export const updateTopicMetadataImpl = async (
  get: () => ChatStore,
  id: string,
  metadata: UpdateTopicMetadataInput & Pick<ChatTopicMetadata, 'onboardingSession'>,
): Promise<void> => {
  const topic = topicSelectors.getTopicById(id)(get());
  if (!topic) {
    await topicService.updateTopicMetadata(id, metadata);
    await get()
      .refreshTopic()
      .catch(() => undefined);
    return;
  }

  const mergedMetadata = { ...topic.metadata, ...metadata };
  get().internal_dispatchTopic({
    type: 'updateTopic',
    id,
    value: { metadata: mergedMetadata },
  });

  try {
    await topicService.updateTopicMetadata(id, metadata);
  } catch (error) {
    get().internal_dispatchTopic({
      type: 'updateTopic',
      id,
      value: { metadata: topic.metadata },
    });
    throw error;
  }
  await get()
    .refreshTopic()
    .catch(() => undefined);
};

export const removeSessionTopicsImpl = async (
  get: () => ChatStore,
  removeTopicDetails: (predicate: (topic: ChatTopic) => boolean) => void,
  scope: TopicBatchDeleteScope = 'own',
): Promise<void> => {
  const { switchTopic, activeAgentId, refreshTopic } = get();
  if (!activeAgentId) return;

  await topicService.removeTopicsByAgentId(activeAgentId, scope);
  removeTopicDetails((topic) => topic.sessionId === activeAgentId);
  await refreshTopic();
  void get().evictConversationMessages((ctx) => ctx.agentId === activeAgentId);

  switchTopic(null);
};

export const removeGroupTopicsImpl = async (
  get: () => ChatStore,
  removeTopicDetails: (predicate: (topic: ChatTopic) => boolean) => void,
  groupId: string,
  scope: TopicBatchDeleteScope = 'own',
): Promise<void> => {
  const { switchTopic, refreshTopic } = get();

  await topicService.removeTopicsByGroupId(groupId, scope);
  removeTopicDetails(() => true);
  await refreshTopic();
  void get().evictConversationMessages((ctx) => ctx.groupId === groupId);

  switchTopic(null);
};

export const removeAllTopicsImpl = async (
  get: () => ChatStore,
  removeTopicDetails: (predicate: (topic: ChatTopic) => boolean) => void,
): Promise<void> => {
  const { refreshTopic } = get();

  await topicService.removeAllTopic();
  removeTopicDetails(() => true);
  await refreshTopic();
  void get().evictConversationMessages();
};

export const removeTopicImpl = async (
  get: () => ChatStore,
  id: string,
  removeFiles?: boolean,
): Promise<void> => {
  const { activeAgentId, activeGroupId, activeTopicId, switchTopic, refreshTopic } = get();
  if (!activeAgentId && !activeGroupId) return;

  await topicService.removeTopic(id, removeFiles);
  get().internal_dispatchTopic({ type: 'deleteTopic', id }, 'removeTopic');
  await refreshTopic();
  void get().evictConversationMessages((ctx) => ctx.topicId === id);

  if (activeTopicId === id) switchTopic(null);
};

export const removeUnstarredTopicImpl = async (
  get: () => ChatStore,
  options?: RemoveUnstarredTopicOptions,
): Promise<void> => {
  const { refreshTopic, switchTopic } = get();
  const topics = topicSelectors.currentUnFavTopics(get());
  const currentUserId = userProfileSelectors.userId(useUserStore.getState());
  const topicIds = topics
    .filter((topic) => !options?.onlyOwn || (!!currentUserId && topic.userId === currentUserId))
    .map((topic) => topic.id);

  await topicService.batchRemoveTopics(topicIds);
  topicIds.forEach((id) =>
    get().internal_dispatchTopic({ type: 'deleteTopic', id }, 'removeUnstarredTopic'),
  );
  await refreshTopic();
  const removed = new Set(topicIds);
  void get().evictConversationMessages((ctx) => !!ctx.topicId && removed.has(ctx.topicId));

  switchTopic(null);
};

export const batchMoveTopicsToAgentImpl = async (
  get: () => ChatStore,
  topicIds: string[],
  targetAgentId: string,
): Promise<void> => {
  if (topicIds.length === 0) return;

  const { activeTopicId, switchTopic, refreshTopic } = get();

  await topicService.batchMoveTopics(topicIds, targetAgentId);

  topicIds.forEach((id) =>
    get().internal_dispatchTopic({ type: 'deleteTopic', id }, 'batchMoveTopicsToAgent'),
  );
  await refreshTopic();
  const moved = new Set(topicIds);
  void get().evictConversationMessages((ctx) => !!ctx.topicId && moved.has(ctx.topicId));

  if (activeTopicId && topicIds.includes(activeTopicId)) switchTopic(null);
};

export const internalCreateTopicImpl = async (
  get: () => ChatStore,
  params: CreateTopicParams,
): Promise<string> => {
  const pending = get().pendingNewTopicDirectory;
  const targetSessionId = params.sessionId ?? get().activeAgentId;
  const staged = pending?.agentId === targetSessionId ? pending : undefined;
  const createParams: CreateTopicParams = staged
    ? {
        ...params,
        ...(staged.projectWorkingDirectoryId
          ? { projectWorkingDirectoryId: staged.projectWorkingDirectoryId }
          : { projectId: staged.projectId }),
      }
    : params;

  const tmpId = Date.now().toString();
  get().internal_dispatchTopic(
    { type: 'addTopic', value: { ...createParams, id: tmpId } },
    'internal_createTopic',
  );

  const topicId = await topicService.createTopic(createParams);
  if (staged) get().setPendingNewTopicDirectory();
  await get().refreshTopic();

  return topicId;
};
