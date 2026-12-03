import { type ChatStore } from '@/store/chat';

import { n, type SwitchTopicOptions, type TopicSetter } from './types';

export interface SwitchTopicEpochRef {
  isCurrentEpoch: (epoch: number) => boolean;
  nextEpoch: () => number;
}

export const switchTopicImpl = async (
  set: TopicSetter,
  get: () => ChatStore,
  epochRef: SwitchTopicEpochRef,
  id?: string | null,
  options?: SwitchTopicOptions,
): Promise<void> => {
  const opts = options ?? {};

  const { activeAgentId, activeGroupId } = get();

  const shouldClearNewKey = !id || opts.clearNewKey;

  if (shouldClearNewKey) {
    get().clearPortalStack();
  }

  const cleanupAgentId = opts.clearNewKeyContext?.agentId ?? activeAgentId;
  const cleanupGroupId = opts.clearNewKeyContext?.groupId ?? activeGroupId;

  if (shouldClearNewKey && cleanupAgentId) {
    const scope =
      opts.clearNewKeyContext?.scope ?? opts.scope ?? (cleanupGroupId ? 'group' : 'main');

    get().replaceMessages([], {
      context: {
        agentId: cleanupAgentId,
        groupId: cleanupGroupId,
        scope,
        topicId: null,
      },
      action: n('clearNewKeyData'),
    });
  }

  if (opts.onlyIfActiveTopicIn) {
    const activeTopicId = get().activeTopicId || null;
    if (!opts.onlyIfActiveTopicIn.includes(activeTopicId)) return;
  }
  if (
    opts.onlyIfActiveAgentId !== undefined &&
    (activeAgentId ?? null) !== opts.onlyIfActiveAgentId
  )
    return;
  if (
    opts.onlyIfActiveGroupId !== undefined &&
    (activeGroupId ?? null) !== opts.onlyIfActiveGroupId
  )
    return;

  const epoch = epochRef.nextEpoch();
  if (id) {
    set({ pendingNewTopicDirectory: undefined }, false, n('clearPendingNewTopicDirectory'));
  }

  set({ activeTopicId: id || (null as any), activeThreadId: undefined }, false, n('toggleTopic'));

  if (activeAgentId) {
    void get().markTopicRead({ agentId: activeAgentId, topicId: id ?? null });
  }

  if (opts.skipRefreshMessage) return;

  await Promise.resolve();
  if (!epochRef.isCurrentEpoch(epoch)) return;

  await get().revalidateMessages();
};
