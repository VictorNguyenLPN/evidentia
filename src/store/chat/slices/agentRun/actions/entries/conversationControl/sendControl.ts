import { type ConversationContext } from '@lobechat/types';

import { type ChatInputEditor } from '@/features/ChatInput';
import { type OptimisticUpdateContext } from '@/store/chat/slices/message/actions/optimisticUpdate';
import { AI_RUNTIME_OPERATION_TYPES } from '@/store/chat/slices/operation/types';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';

import { type ChatStoreGetter, MESSAGE_CANCEL_FLAT } from './utils';

export const stopGenerateMessageAction = (get: ChatStoreGetter): void => {
  const { activeAgentId, activeTopicId, cancelOperations } = get();

  // Cancel running agent-runtime operations in the current context —
  // client-side (execAgentRuntime), heterogeneous agent (execHeterogeneousAgent),
  // and Gateway-mode (execServerAgentRuntime).
  cancelOperations(
    {
      agentId: activeAgentId,
      status: 'running',
      topicId: activeTopicId,
      type: AI_RUNTIME_OPERATION_TYPES,
    },
    MESSAGE_CANCEL_FLAT,
  );
};

export const cancelSendMessageInServerAction = (
  get: ChatStoreGetter,
  target?: string | ConversationContext,
  editor?: ChatInputEditor | null,
): void => {
  const { activeAgentId, activeGroupId, activeThreadId, activeTopicId } = get();

  const activeContext: ConversationContext = {
    agentId: activeAgentId,
    groupId: activeGroupId,
    threadId: activeThreadId,
    topicId: activeTopicId,
  };
  const targetContext =
    typeof target === 'object'
      ? target
      : {
          ...activeContext,
          topicId: target ?? activeTopicId,
        };
  const contextKey = messageMapKey(targetContext);

  // Cancel operations in the operation system
  const operationIds = get().operationsByContext[contextKey] || [];

  operationIds.forEach((opId) => {
    const operation = get().operations[opId];
    if (operation && operation.type === 'sendMessage' && operation.status === 'running') {
      get().cancelOperation(opId, 'User cancelled');
    }
  });

  // An embedded conversation (for example the create-thread portal) owns a
  // separate editor even though ChatStore only tracks the most recently
  // mounted editor globally. Prefer the explicitly supplied editor. The
  // active-conversation fallback preserves the legacy call sites.
  const targetEditor =
    editor ?? (contextKey === messageMapKey(activeContext) ? get().mainInputEditor : null);
  if (targetEditor) {
    // Only the latest send can own the draft. Never fall back to a stale
    // snapshot from an earlier turn when stopping an accepted message.
    const operationId = [...operationIds]
      .reverse()
      .find((id) => get().operations[id]?.type === 'sendMessage');
    const operation = operationId ? get().operations[operationId] : undefined;
    if (operation?.status === 'cancelled' && operation.metadata.inputEditorTempState) {
      const snapshot = operation.metadata.inputEditorTempState;
      get().updateOperationMetadata(operation.id, { inputEditorTempState: null });
      targetEditor.setJSONState(snapshot);
    }
  }
};

export const clearSendMessageErrorAction = (get: ChatStoreGetter): void => {
  const { activeAgentId, activeGroupId, activeThreadId, activeTopicId } = get();
  const contextKey = messageMapKey({
    agentId: activeAgentId,
    groupId: activeGroupId,
    threadId: activeThreadId,
    topicId: activeTopicId,
  });
  const operationIds = get().operationsByContext[contextKey] || [];

  // Clear error message from all sendMessage operations in current context
  operationIds.forEach((opId) => {
    const op = get().operations[opId];
    if (op && op.type === 'sendMessage' && op.metadata.inputSendErrorMsg) {
      get().updateOperationMetadata(opId, { inputSendErrorMsg: undefined });
    }
  });
};

export const switchMessageBranchAction = async (
  get: ChatStoreGetter,
  messageId: string,
  branchIndex: number,
  context?: OptimisticUpdateContext,
): Promise<void> => {
  const store = get();
  const messageContext = store.internal_getConversationContext(context);
  // A branch change only changes the displayed reply; it does not authorize
  // recovery of an old failure when its card mounts.
  store.revokeHeteroAutoRetry(messageContext);
  await get().optimisticUpdateMessageMetadata(
    messageId,
    { activeBranchIndex: branchIndex },
    context,
  );
};
