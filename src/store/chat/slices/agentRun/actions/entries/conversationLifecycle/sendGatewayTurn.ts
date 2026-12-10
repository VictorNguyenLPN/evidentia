import { type MessageMetadata, toComposerUserMessage } from '@lobechat/types';

import type { ChatStore } from '@/store/chat/store';

import type {
  OptimisticTurnState,
  SendMessageResult,
  SendNotificationController,
  SendPreflightData,
  SendQueueGateReady,
} from './types';
import { syncCreatedThread } from './utils';

export const executeGatewayTurn = async (
  get: () => ChatStore,
  preflight: SendPreflightData,
  optimistic: OptimisticTurnState,
  queueGate: SendQueueGateReady,
  notify: SendNotificationController,
): Promise<SendMessageResult | undefined> => {
  const {
    context,
    editorData,
    fileIdList,
    hasMentionedAgents,
    mentionedAgents,
    message,
    newTopicProject,
    onTopicCreated,
    operationContext,
    optimisticUserMessageId,
    requestMetadata,
    runtimeType,
    selectedSkillIds,
    selectedTools,
    sourceTopic,
    targetInputEditor,
    userMessageMetadata,
    willCreateNewTopic,
  } = preflight;

  const {
    abortController,
    cleanupTempMessages,
    clearOptimisticTopicActive,
    isOptimisticTopicActive,
    newTopicModelOverride,
    operationId,
    optimisticTopic,
    parentId,
    restoreComposerAfterFailedSend,
    restoreUnacceptedVoiceMessageContext,
    rollbackOptimisticTopic,
    sendRunLifecycle,
    sendRunScope,
    tempAssistantId,
    tempId,
    workingDirectoryMetadata,
  } = optimistic;

  const { clientOperations, replaceableGatewayOperationId } = queueGate;

  try {
    const result = await get().executeGatewayAgent({
      clientIds: {
        assistantMessageId: tempAssistantId,
        topicId: optimisticTopic?.id,
        userMessageId: tempId,
        userMessageParentId: willCreateNewTopic ? undefined : parentId,
      },
      context: willCreateNewTopic ? { ...operationContext, topicId: undefined } : operationContext,
      messageContext: operationContext,
      fileIds: fileIdList,
      message,
      metadata: (userMessageMetadata as Pick<MessageMetadata, 'steer'> | undefined)?.steer
        ? { ...requestMetadata, steer: true }
        : requestMetadata,
      onMessageAccepted: notify.notifyMessageAccepted,
      onStartRequestSent: () =>
        get().updateOperationMetadata(operationId, { inputEditorTempState: null }),
      onTopicCreated: context.isolatedTopic ? onTopicCreated : undefined,
      ...(newTopicModelOverride && {
        newTopicLlm: {
          model: newTopicModelOverride.model,
          provider: newTopicModelOverride.provider,
        },
      }),
      parentOperationId: operationId,
      clientOperations,
      replacesOperationId: replaceableGatewayOperationId,
      optimisticTopic,
      newTopicMetadata: sourceTopic && !optimisticTopic ? workingDirectoryMetadata : undefined,
      ...newTopicProject,
      selectedToolIds:
        selectedTools.length > 0 ? selectedTools.map((tool) => tool.identifier) : undefined,
      selectedSkillIds: selectedSkillIds.length ? selectedSkillIds : undefined,
      mentionedAgents: hasMentionedAgents ? mentionedAgents : undefined,
      tempMessageIds: [tempAssistantId],
      userMessage: toComposerUserMessage({ editorData, metadata: userMessageMetadata }),
    });
    const cancelledAfterPersistence = abortController.signal.aborted;

    if (result.createdThreadId) {
      syncCreatedThread(get, operationId, result.createdThreadId, context.sourceMessageId);
    }

    if (result.topicId) {
      if (newTopicModelOverride && get().pendingNewTopicLlm === newTopicModelOverride)
        get().setPendingNewTopicLlm(undefined);
      if (optimisticTopic && isOptimisticTopicActive()) {
        clearOptimisticTopicActive();
      }
      if (!cancelledAfterPersistence) {
        void sendRunLifecycle
          .afterUserMessagePersisted({
            assistantMessageId: result.assistantMessageId,
            context: {
              ...operationContext,
              ...(result.createdThreadId && {
                isNew: false,
                threadId: result.createdThreadId,
              }),
              topicId: result.topicId,
            },
            isCreateNewTopic: willCreateNewTopic,
            operationId,
            runId: operationId,
            runScope: sendRunScope,
            runtimeType,
            topicId: result.topicId,
          })
          .catch(console.error);
      }
    } else {
      rollbackOptimisticTopic('sendMessage/rollbackOptimisticTopic');
    }

    notify.notifyMessagePersisted();

    return {
      assistantMessageId: result.assistantMessageId,
      createdThreadId: result.createdThreadId,
      createdTopicId: willCreateNewTopic ? result.topicId : undefined,
      userMessageId: result.userMessageId,
    };
  } catch (e) {
    const op = get().operations[operationId];
    if (op?.status === 'cancelled') {
      if (!targetInputEditor?.getMarkdownContent?.().trim()) restoreComposerAfterFailedSend(e);
      cleanupTempMessages({
        preserveOptimisticUser: Boolean(optimisticUserMessageId && !notify.hasNotifiedAccepted()),
      });
      notify.detachUnacceptedCallerAbort();
      rollbackOptimisticTopic('sendMessage/rollbackOptimisticTopic');
      restoreUnacceptedVoiceMessageContext();
      return;
    }

    console.error('[Gateway] Failed to start server-side agent:', e);
    get().failOperation(operationId, {
      message: e instanceof Error ? e.message : 'Unknown error',
      type: 'GatewayError',
    });
    restoreComposerAfterFailedSend(e);
    cleanupTempMessages({
      preserveOptimisticUser: Boolean(optimisticUserMessageId && !notify.hasNotifiedAccepted()),
    });
    notify.detachUnacceptedCallerAbort();
    rollbackOptimisticTopic('sendMessage/rollbackOptimisticTopic');
    restoreUnacceptedVoiceMessageContext();
    return;
  }
};
