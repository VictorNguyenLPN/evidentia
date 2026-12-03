import { collectHeteroAttachedFiles } from '@lobechat/heterogeneous-agents';
import {
  applyTopicModelToHeterogeneousProvider,
  type MessageMetadata,
  type SendMessageServerResponse,
} from '@lobechat/types';
import { toast } from '@lobehub/ui';
import { t } from 'i18next';

import { aiAgentService } from '@/services/aiAgent';
import { aiChatService } from '@/services/aiChat';
import { topicSelectors } from '@/store/chat/selectors';
import { leaveBlankConversationBucket } from '@/store/chat/slices/agentRun/actions/clearBlankBucket';
import { toDirectMentionThreadTitle } from '@/store/chat/slices/agentRun/actions/dispatch/directMentionExecutor';
import {
  getNativeHeteroSessionBindingKey,
  resolveHeteroResume,
} from '@/store/chat/slices/agentRun/actions/transports/hetero/heteroResume';
import { resolveTopicHeteroPin } from '@/store/chat/slices/topic/selectors';
import type { ChatStore } from '@/store/chat/store';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { useGlobalStore } from '@/store/global';
import { systemStatusSelectors } from '@/store/global/selectors';
import { aggregateSubagentMetrics } from '@/utils/subagentMetrics';

import { mergePartialPersistedMessages } from '../persistedMessages';
import type {
  OptimisticTurnState,
  SendMessageResult,
  SendMessageServerResponseMeta,
  SendNotificationController,
  SendPreflightData,
} from './types';
import { getTopicFilter, migrateTurnContextBuckets, throwIfSendAborted } from './utils';

export const executeHeteroTurn = async (
  get: () => ChatStore,
  preflight: SendPreflightData,
  optimistic: OptimisticTurnState,
  notify: SendNotificationController,
): Promise<SendMessageResult | undefined> => {
  const {
    agentId,
    context,
    contextSelections,
    currentContextKey,
    directMentionRoute,
    editorData,
    fileIdList,
    heterogeneousProvider,
    message,
    newTopicTitle,
    onTopicCreated,
    operationContext,
    optimisticUserMessageId,
    pageSelections,
    runtimeType,
    sendOriginWorkspaceId,
    signal,
    stagedProjectId,
    topicListAgentId,
    userMessageMetadata,
    willCreateNewTopic,
  } = preflight;

  const {
    abortController,
    cleanupTempMessages,
    existingTopic,
    isOptimisticTopicActive,
    messages,
    newTopicModelSnapshot,
    operationId,
    optimisticTopic,
    optimisticTopicMetadata,
    parentId,
    resolveOptimisticTopic,
    restoreComposerAfterFailedSend,
    restoreUnacceptedVoiceMessageContext,
    rollbackOptimisticTopic,
    sendRunLifecycle,
    sendRunScope,
    tempAssistantId,
    tempId,
    workingDirectory,
    workingDirectoryConfig,
  } = optimistic;

  let heteroData: SendMessageServerResponse | undefined;
  try {
    throwIfSendAborted(signal);
    heteroData = await aiChatService.sendMessageInServer(
      {
        agentId: operationContext.agentId,
        groupId: operationContext.groupId ?? undefined,
        newAssistantMessage: {
          agentId: directMentionRoute ? agentId : undefined,
          id: tempAssistantId,
          provider: heterogeneousProvider.type,
        },
        newTopic: willCreateNewTopic
          ? {
              id: optimisticTopic?.id,
              metadata: optimisticTopicMetadata,
              ...newTopicModelSnapshot,
              projectId: stagedProjectId,
              title: newTopicTitle,
              topicMessageIds: messages.map((m) => m.id),
            }
          : undefined,
        newUserMessage: {
          content: message,
          editorData,
          files: fileIdList,
          id: tempId,
          metadata: userMessageMetadata,
          contextSelections,
          pageSelections,
          parentId,
        },
        threadId: operationContext.threadId ?? undefined,
        topicFilter: getTopicFilter(get, topicListAgentId, operationContext.groupId ?? undefined),
        topicPageSize: systemStatusSelectors.topicPageSize(useGlobalStore.getState()),
        topicId: willCreateNewTopic ? undefined : (operationContext.topicId ?? undefined),
      },
      abortController,
    );
  } catch (e) {
    console.error('[HeterogeneousAgent] Failed to persist messages:', e);
    if (get().operations[operationId]?.status !== 'cancelled') {
      get().failOperation(operationId, {
        message: e instanceof Error ? e.message : 'Unknown error',
        type: 'HeterogeneousAgentError',
      });
      restoreComposerAfterFailedSend(e);
    }
    cleanupTempMessages({ preserveOptimisticUser: Boolean(optimisticUserMessageId) });
    notify.detachUnacceptedCallerAbort();
    rollbackOptimisticTopic('sendMessage/rollbackOptimisticTopic');
    restoreUnacceptedVoiceMessageContext();
    return;
  }

  if (!heteroData) {
    cleanupTempMessages({ preserveOptimisticUser: Boolean(optimisticUserMessageId) });
    notify.detachUnacceptedCallerAbort();
    rollbackOptimisticTopic('sendMessage/rollbackOptimisticTopic');
    restoreUnacceptedVoiceMessageContext();
    return;
  }
  notify.notifyMessageAccepted();

  const heteroTopicId = heteroData.topicId ?? operationContext.topicId;
  const shouldResolveNewTopicKey = !!heteroTopicId && operationContext.scope !== 'thread';
  const heteroContext = {
    ...operationContext,
    ...(shouldResolveNewTopicKey ? { isNew: false } : {}),
    topicId: heteroTopicId,
  };
  const heteroResponseMeta = heteroData as SendMessageServerResponseMeta;
  const heteroMessageKey = messageMapKey(heteroContext);
  migrateTurnContextBuckets(get, {
    currentContextKey,
    finalContext: heteroContext,
    finalMessageKey: heteroMessageKey,
    operationContext,
    willCreateNewTopic,
  });

  const heteroMessages = heteroResponseMeta.__isPartialMessages
    ? mergePartialPersistedMessages(
        get().messagesMap[heteroMessageKey] || [],
        heteroData.messages,
        [tempId, tempAssistantId],
      )
    : heteroData.messages;

  get().replaceMessages(heteroMessages, {
    action: 'sendMessage/serverResponse',
    context: heteroContext,
  });

  if (heteroData.isCreateNewTopic && heteroData.topicId) {
    if (heteroData.topics) {
      if (optimisticTopic && isOptimisticTopicActive()) {
        resolveOptimisticTopic(heteroData.topicId, newTopicTitle);
      }
      const pageSize = systemStatusSelectors.topicPageSize(useGlobalStore.getState());
      get().internal_updateTopics(topicListAgentId, {
        groupId: operationContext.groupId,
        items: heteroData.topics.items,
        pageSize,
        total: heteroData.topics.total,
      });
    } else if (!context.isolatedTopic) {
      resolveOptimisticTopic(heteroData.topicId, newTopicTitle);
      void Promise.resolve(get().refreshTopic()).catch(console.error);
    }
    if (context.isolatedTopic) await onTopicCreated?.(heteroData.topicId);
    await leaveBlankConversationBucket(get, operationContext, {
      isolated: context.isolatedTopic,
      topicId: heteroData.topicId,
    });
  }

  let directMentionThreadId: string | undefined;
  let heteroExecutionAssistantId = heteroData.assistantMessageId;
  let heteroExecutionContext = heteroContext;

  if (directMentionRoute) {
    if (!heteroTopicId) throw new Error('Direct mention requires a persisted topic');

    const task = await aiAgentService.createClientTaskThread({
      agentId,
      assistantMessage: { provider: heterogeneousProvider.type },
      instruction: message,
      parentMessageId: heteroData.assistantMessageId,
      title: toDirectMentionThreadTitle(message),
      topicId: heteroTopicId,
    });
    if (!task.assistantMessageId) {
      throw new Error('Direct mention thread is missing an assistant placeholder');
    }

    directMentionThreadId = task.threadId;
    heteroExecutionAssistantId = task.assistantMessageId;
    heteroExecutionContext = {
      ...heteroContext,
      agentId,
      scope: 'sub_agent',
      subAgentId: agentId,
      threadId: task.threadId,
    };
    get().replaceMessages(task.threadMessages, { context: heteroExecutionContext });
    void get().refreshThreads();
  }

  get().completeOperation(operationId);
  notify.notifyMessagePersisted();

  if (abortController.signal.aborted) {
    return {
      assistantMessageId: heteroData.assistantMessageId,
      createdTopicId: heteroData.isCreateNewTopic ? heteroData.topicId : undefined,
      userMessageId: heteroData.userMessageId,
    };
  }

  void sendRunLifecycle
    .afterUserMessagePersisted({
      assistantMessageId: heteroData.assistantMessageId,
      context: heteroContext,
      isCreateNewTopic: heteroData.isCreateNewTopic,
      operationId,
      runId: operationId,
      runScope: sendRunScope,
      runtimeType,
      topicId: heteroData.topicId,
    })
    .catch(console.error);

  const { operationId: heteroOpId } = get().startOperation({
    context: heteroExecutionContext,
    label: 'Heterogeneous Agent Execution',
    metadata: { heteroAutoRetryAvailable: true, heterogeneousType: heterogeneousProvider.type },
    parentOperationId: operationId,
    type: 'execHeterogeneousAgent',
  });

  get().associateMessageWithOperation(heteroData.assistantMessageId, heteroOpId);
  get().associateMessageWithOperation(heteroExecutionAssistantId, heteroOpId);

  try {
    const { executeHeterogeneousAgent } =
      await import('../../transports/hetero/heterogeneousAgentExecutor');
    const userMsg = heteroData.messages.find((m: any) => m.id === heteroData.userMessageId);
    const persistedImageList = userMsg?.imageList;
    const persistedAttachedFiles = userMsg ? collectHeteroAttachedFiles(userMsg) : [];
    const persistedMetadata = userMsg?.metadata as MessageMetadata | undefined;
    const effectiveContextSelections = contextSelections?.length
      ? contextSelections
      : persistedMetadata?.contextSelections;
    const effectivePageSelections = pageSelections?.length
      ? pageSelections
      : persistedMetadata?.pageSelections;

    const topic =
      (heteroContext.topicId
        ? topicSelectors.getTopicById(heteroContext.topicId)(get())
        : undefined) ?? existingTopic;
    const providerBinding = heterogeneousProvider.authMode === 'api';
    const { cwdChanged, reason, resumeBindingKey, resumeSessionId } = resolveHeteroResume(
      topic?.metadata,
      workingDirectory,
      {
        currentBindingKey: providerBinding
          ? undefined
          : getNativeHeteroSessionBindingKey(heterogeneousProvider.type),
        providerBinding,
      },
    );
    if (cwdChanged) {
      toast.info(t('heteroAgent.resumeReset.cwdChanged', { ns: 'chat' }));
    } else if (reason === 'binding_changed') {
      toast.info(t('heteroAgent.resumeReset.bindingChanged', { ns: 'chat' }));
    }
    const effectiveHeterogeneousProvider = applyTopicModelToHeterogeneousProvider(
      heterogeneousProvider,
      resolveTopicHeteroPin(topic),
    );

    await executeHeterogeneousAgent(get, {
      assistantMessageId: heteroExecutionAssistantId,
      attachedFiles: persistedAttachedFiles.length ? persistedAttachedFiles : undefined,
      context: heteroExecutionContext,
      contextSelections: effectiveContextSelections,
      heterogeneousProvider: effectiveHeterogeneousProvider,
      imageList: persistedImageList?.length ? persistedImageList : undefined,
      message,
      operationId: heteroOpId,
      pageSelections: effectivePageSelections,
      resumeBindingKey,
      resumeSessionId,
      workingDirectory,
      workingDirectoryConfig,
      workspaceId: sendOriginWorkspaceId,
    });

    if (directMentionThreadId) {
      const threadMessages = get().dbMessagesMap[messageMapKey(heteroExecutionContext)] || [];
      const metrics = aggregateSubagentMetrics(threadMessages);
      const resultContent =
        threadMessages.findLast((item) => item.role === 'assistant')?.content || '';
      await aiAgentService.updateClientTaskThreadStatus({
        completionReason: 'done',
        metadata: {
          totalMessages: threadMessages.length,
          totalTokens: metrics.totalTokens,
          totalToolCalls: metrics.toolCalls,
        },
        resultContent,
        threadId: directMentionThreadId,
      });
      get().internal_dispatchMessage(
        {
          id: heteroData.assistantMessageId,
          type: 'updateMessage',
          value: { content: resultContent },
        },
        { context: heteroContext },
      );
      void get().refreshThreads();
    }
  } catch (e) {
    console.error('[HeterogeneousAgent] Execution failed:', e);
    get().failOperation(heteroOpId, {
      message: e instanceof Error ? e.message : 'Unknown error',
      type: 'HeterogeneousAgentError',
    });
  }

  return {
    assistantMessageId: heteroData.assistantMessageId,
    createdTopicId: heteroData.isCreateNewTopic ? heteroData.topicId : undefined,
    userMessageId: heteroData.userMessageId,
  };
};
