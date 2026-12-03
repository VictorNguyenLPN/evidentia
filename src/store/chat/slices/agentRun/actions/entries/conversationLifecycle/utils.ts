import type { ConversationContext } from '@lobechat/types';

import { PortalViewType } from '@/store/chat/slices/portal/initialState';
import { chatPortalSelectors } from '@/store/chat/slices/portal/selectors';
import { topicListFilterOf } from '@/store/chat/slices/topic/projection';
import type { ChatStore } from '@/store/chat/store';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { topicMapKey } from '@/store/chat/utils/topicMapKey';
import { getFileStoreState } from '@/store/file/store';

export const throwIfSendAborted = (signal?: AbortSignal) => {
  if (!signal?.aborted) return;

  throw signal.reason instanceof Error
    ? signal.reason
    : new DOMException('Message send was cancelled', 'AbortError');
};

/** The active topic-list filter, forwarded to `sendMessageInServer` (see `topicListFilterOf`). */
export const getTopicFilter = (get: () => ChatStore, agentId?: string, groupId?: string) =>
  agentId || groupId
    ? topicListFilterOf(get().topicDataMap[topicMapKey({ agentId, groupId })])
    : undefined;

/**
 * Land a thread the server created for this send: record it on the operation,
 * pivot the portal from the staged `isNew` thread to the persisted one, and
 * refresh the sidebar's nested list.
 */
export const syncCreatedThread = (
  get: () => ChatStore,
  operationId: string,
  createdThreadId: string,
  sourceMessageId?: string,
): void => {
  get().updateOperationMetadata(operationId, { createdThreadId });

  const currentPortalViewType = chatPortalSelectors.currentViewType(get());
  if (currentPortalViewType === PortalViewType.Thread) {
    get().openThreadInPortal(createdThreadId, sourceMessageId);
  } else {
    get().syncThreadInPortal(createdThreadId, sourceMessageId);
  }

  void Promise.resolve(get().refreshThreads()).catch(console.error);
};

/**
 * Migrate queued messages, composer attachments, and voice uploads from the
 * optimistic pre-persist key onto the finalized topic/thread key.
 */
export const migrateTurnContextBuckets = (
  get: () => ChatStore,
  params: {
    currentContextKey: string;
    finalContext: ConversationContext;
    finalMessageKey: string;
    operationContext: ConversationContext;
    willCreateNewTopic: boolean;
  },
): void => {
  const { currentContextKey, finalContext, finalMessageKey, operationContext, willCreateNewTopic } =
    params;
  get().moveQueuedMessages(currentContextKey, finalMessageKey);
  getFileStoreState().moveChatComposerAttachments(currentContextKey, finalMessageKey);
  if (willCreateNewTopic) {
    get().moveQueuedMessages(
      messageMapKey({ ...operationContext, topicId: null }),
      finalMessageKey,
    );
  }
  get().moveVoiceMessages(operationContext, finalContext);
};
