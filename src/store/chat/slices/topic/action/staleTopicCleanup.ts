import { topicService } from '@/services/topic';
import { type ChatStore } from '@/store/chat';
import { topicMapKey } from '@/store/chat/utils/topicMapKey';
import { getHomeStoreState } from '@/store/home';

import { type PendingTopicStatusWrites } from '../pendingStatusWrites';
import { topicSelectors } from '../selectors';
import { n, type RunningTopicForWatchdog, type TopicPatchScope } from './types';

const STALE_RUNNING_TOPIC_TIMEOUT = 2 * 60 * 60 * 1000;
const STALE_RUNNING_TOPIC_QUERY_PAGE_SIZE = 500;

const getTopicUpdatedAt = (topic: RunningTopicForWatchdog): number | undefined => {
  const timestamp =
    typeof topic.updatedAt === 'number' ? topic.updatedAt : new Date(topic.updatedAt).getTime();

  return Number.isFinite(timestamp) ? timestamp : undefined;
};

const hasAliveOperationForTopic = (get: () => ChatStore, topicId: string): boolean => {
  const operations = Object.values(get().operations);

  return operations.some((operation) => {
    if (operation.status !== 'running') return false;
    if (operation.metadata.isAborting) return false;
    if (operation.abortController.signal.aborted) return false;

    return operation.context.topicId === topicId;
  });
};

const getStaleRunningTopicPatchScope = (topic: RunningTopicForWatchdog): TopicPatchScope => {
  const groupId = topic.groupId ?? undefined;

  if (groupId) return { groupId, scope: 'group' };

  return { agentId: topic.agentId ?? undefined };
};

const clearStaleRunningOperationMetadata = async (
  get: () => ChatStore,
  topic: RunningTopicForWatchdog,
  patchScope: TopicPatchScope,
): Promise<void> => {
  if (!topic.metadata?.runningOperation) return;

  const key = topicMapKey(patchScope);
  const currentTopic = get().topicDataMap[key]?.items.find((item) => item.id === topic.id);
  const metadata = currentTopic?.metadata ?? topic.metadata;

  await topicService.updateTopicMetadata(topic.id, { runningOperation: null });

  get().internal_dispatchTopic({
    ...patchScope,
    id: topic.id,
    type: 'updateTopic',
    value: { metadata: { ...metadata, runningOperation: null } },
  });
};

export interface StaleCleanupStateRef {
  isInFlight: () => boolean;
  setInFlight: (inFlight: boolean) => void;
}

export const cleanupStaleRunningTopicsImpl = async (
  get: () => ChatStore,
  cleanupState: StaleCleanupStateRef,
): Promise<number> => {
  if (cleanupState.isInFlight()) return 0;

  cleanupState.setInFlight(true);

  try {
    const runningTopics = (await topicService.queryTopics({
      pageSize: STALE_RUNNING_TOPIC_QUERY_PAGE_SIZE,
      statuses: ['running'],
    })) as RunningTopicForWatchdog[];

    const now = Date.now();
    const staleTopics = runningTopics.filter((topic) => {
      const updatedAt = getTopicUpdatedAt(topic);
      if (!updatedAt) return false;
      if (now - updatedAt <= STALE_RUNNING_TOPIC_TIMEOUT) return false;

      return !hasAliveOperationForTopic(get, topic.id);
    });

    const cleanedResults = await Promise.all(
      staleTopics.map(async (topic) => {
        try {
          const patchScope = getStaleRunningTopicPatchScope(topic);

          await clearStaleRunningOperationMetadata(get, topic, patchScope);

          await get().updateTopicStatus({
            ...patchScope,
            status: 'active',
            topicId: topic.id,
          });

          return true;
        } catch (err) {
          console.error('[cleanupStaleRunningTopics] retire stale topic failed:', err);
          return false;
        }
      }),
    );

    void get()
      .settleAllUnbackedTopicRuns()
      .catch((err) =>
        console.error('[cleanupStaleRunningTopics] unbacked local run sweep failed:', err),
      );

    const cleanedCount = cleanedResults.filter(Boolean).length;

    if (cleanedCount > 0) {
      void getHomeStoreState().refreshAgentList?.();
    }

    return cleanedCount;
  } catch (err) {
    console.error('[cleanupStaleRunningTopics] failed:', err);
    return 0;
  } finally {
    cleanupState.setInFlight(false);
  }
};

/**
 * Fold scheduled work's server-side transition into the topic map.
 */
export const syncScheduledTopicRunImpl = async (
  get: () => ChatStore,
  pendingTopicStatusWrites: PendingTopicStatusWrites,
  topicId: string,
): Promise<boolean> => {
  const stored = topicSelectors.getTopicById(topicId)(get());
  if (stored?.status !== 'scheduled') return false;

  const fetched = await topicService.getTopicDetail(topicId);
  if (!fetched) return false;

  const fresh = pendingTopicStatusWrites.apply(fetched, 'server');
  if (fresh.status !== fetched.status) return false;

  const stillScheduled = fresh.status === 'scheduled' && !!fresh.metadata?.scheduledRun;
  if (stillScheduled) {
    const pending = fresh.metadata?.scheduledRun;
    const previous = stored.metadata?.scheduledRun;
    if (
      pending?.kind !== 'worktree_start' ||
      previous?.kind !== 'worktree_start' ||
      !!pending.waitingForDevice === !!previous.waitingForDevice
    )
      return false;
  }

  if (topicSelectors.getTopicById(topicId)(get())?.status !== 'scheduled') return false;

  get().internal_dispatchTopic(
    {
      id: topicId,
      type: 'updateTopic',
      value: { metadata: fresh.metadata, status: fresh.status },
    },
    n('syncScheduledTopicRun'),
  );

  if (!stillScheduled) await get().refreshMessages();

  return true;
};
