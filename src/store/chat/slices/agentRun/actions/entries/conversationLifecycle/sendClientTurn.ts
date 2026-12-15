import { createCallAgentManifest } from '@lobechat/builtin-tool-agent-management';
import { isDesktop } from '@lobechat/const';
import { formatSelectedSkillsContext, formatSelectedToolsContext } from '@lobechat/context-engine';
import type { SendMessageServerResponse } from '@lobechat/types';
import { RequestTrigger } from '@lobechat/types';

import { isPersonalChatScope } from '@/const/personalChatApi';
import { aiChatService } from '@/services/aiChat';
import { resolveAgentConfig } from '@/services/chat/mecha/agentConfigResolver';
import { messageService } from '@/services/message';
import { personalChatApiService } from '@/services/personalChatApi';
import { getAgentStoreState } from '@/store/agent';
import { agentSelectors } from '@/store/agent/selectors';
import {
  dbMessageSelectors,
  displayMessageSelectors,
  topicSelectors,
} from '@/store/chat/selectors';
import { leaveBlankConversationBucket } from '@/store/chat/slices/agentRun/actions/clearBlankBucket';
import { executeDirectMention } from '@/store/chat/slices/agentRun/actions/dispatch/directMentionExecutor';
import type { ChatStore } from '@/store/chat/store';
import {
  mergeAgentRuntimeInitialContexts,
  resolveActiveTopicDocumentInitialContext,
} from '@/store/chat/utils/activeTopicDocumentContext';
import { isLocalOnlyMessage } from '@/store/chat/utils/localMessages';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { useGlobalStore } from '@/store/global';
import { systemStatusSelectors } from '@/store/global/selectors';
import { getConfiguredChatLlm } from '@/store/user/slices/settings/selectors/systemAgent';
import { getUserStoreState } from '@/store/user/store';

import { parseSelectedSkillsFromEditorData, parseSelectedToolsFromEditorData } from '../commandBus';
import { resolveSendResponseMessages } from '../persistedMessages';
import type {
  OptimisticTurnState,
  SendMessageResult,
  SendMessageServerResponseMeta,
  SendNotificationController,
  SendPreflightData,
} from './types';
import {
  getTopicFilter,
  migrateTurnContextBuckets,
  syncCreatedThread,
  throwIfSendAborted,
} from './utils';

export const executeClientTurn = async (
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
    enrichedSelectedSkills,
    enrichedSelectedTools,
    executeClientAgent,
    fileIdList,
    forceNewTopicFromExisting,
    hasMentionedAgents,
    mentionedAgents,
    message,
    newThread,
    newTopicTitle,
    onTopicCreated,
    operationContext,
    optimisticUserMessageId,
    pageSelections,
    requestMetadata,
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
    isOptimisticTopicActive,
    messages,
    newTopicModelOverride,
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
  } = optimistic;

  let data: SendMessageServerResponse | undefined;
  let runLlm: { model: string; provider: string } | undefined;
  const isCreatedTopicResponse = (response?: SendMessageServerResponse) =>
    Boolean(response && (response.isCreateNewTopic || (willCreateNewTopic && !!response.topicId)));

  try {
    throwIfSendAborted(signal);
    const topicId = operationContext.topicId;
    const pinnedLlm =
      !isDesktop && !willCreateNewTopic && topicId
        ? topicSelectors.getTopicModelById(topicId)(get())
        : undefined;
    const selection = isDesktop
      ? newTopicModelOverride
      : (newTopicModelSnapshot ?? pinnedLlm ?? getConfiguredChatLlm(getUserStoreState()));
    const defaultLlm =
      selection?.model && selection.provider
        ? selection
        : isDesktop
          ? agentSelectors.getAgentConfigById(agentId)(getAgentStoreState())
          : resolveAgentConfig({ agentId, scope: operationContext.scope }).agentConfig;
    const canUsePersonalApi =
      !isDesktop &&
      !sendOriginWorkspaceId &&
      !operationContext.groupId &&
      !directMentionRoute &&
      isPersonalChatScope(operationContext.scope) &&
      (!requestMetadata?.trigger || requestMetadata.trigger === RequestTrigger.Chat);
    const personal = canUsePersonalApi
      ? await personalChatApiService.resolveChat(abortController.signal)
      : null;
    const model = personal?.model ?? selection?.model ?? defaultLlm.model;
    const provider = personal?.provider || selection?.provider || defaultLlm.provider;
    if (!isDesktop && model && provider) runLlm = { model, provider };

    const previouslyMentionedSkills = new Set<string>();
    const previouslyMentionedTools = new Set<string>();

    for (const m of messages) {
      if (m.role !== 'user') continue;
      for (const s of parseSelectedSkillsFromEditorData(m.editorData ?? undefined)) {
        previouslyMentionedSkills.add(s.identifier);
      }
      for (const tool of parseSelectedToolsFromEditorData(m.editorData ?? undefined)) {
        previouslyMentionedTools.add(tool.identifier);
      }
    }
    const dedupedSkills = enrichedSelectedSkills.filter(
      (s) => !previouslyMentionedSkills.has(s.identifier),
    );
    const dedupedTools = enrichedSelectedTools.filter(
      (tool) => !previouslyMentionedTools.has(tool.identifier),
    );

    const skillContext = formatSelectedSkillsContext(dedupedSkills);
    const toolContext = formatSelectedToolsContext(dedupedTools);
    const contextSuffix = [skillContext, toolContext].filter(Boolean).join('\n');
    const persistedContent = contextSuffix ? `${message}\n\n${contextSuffix}` : message;
    data = await aiChatService.sendMessageInServer(
      {
        newUserMessage: {
          content: persistedContent,
          editorData,
          files: fileIdList,
          id: tempId,
          metadata: userMessageMetadata,
          contextSelections,
          pageSelections,
          parentId,
        },
        preloadMessages: undefined,
        topicId: willCreateNewTopic ? undefined : (topicId ?? undefined),
        topicFilter: getTopicFilter(get, topicListAgentId, operationContext.groupId ?? undefined),
        topicPageSize: systemStatusSelectors.topicPageSize(useGlobalStore.getState()),
        threadId: operationContext.threadId ?? undefined,
        newThread: newThread
          ? {
              sourceMessageId: newThread.sourceMessageId,
              type: newThread.type,
            }
          : undefined,
        newTopic: willCreateNewTopic
          ? {
              ...newTopicModelSnapshot,
              id: optimisticTopic?.id,
              metadata: optimisticTopicMetadata,
              projectId: stagedProjectId,
              topicMessageIds: forceNewTopicFromExisting ? [] : messages.map((m) => m.id),
              title: newTopicTitle,
            }
          : undefined,
        agentId: operationContext.agentId,
        groupId: operationContext.groupId ?? undefined,
        newAssistantMessage: {
          agentId: directMentionRoute ? agentId : undefined,
          id: tempAssistantId,
          metadata: operationContext.isSupervisor
            ? { isSupervisor: true, orchestrationRole: 'supervisor' as const }
            : undefined,
          model,
          provider: provider!,
        },
      },
      abortController,
    );
    notify.notifyMessageAccepted();
    const responseMeta = data as SendMessageServerResponseMeta;
    let finalTopicId = data.topicId ?? operationContext.topicId;
    const finalThreadId = data.createdThreadId ?? operationContext.threadId;
    const isCreateNewTopic = isCreatedTopicResponse(data);
    if (
      isCreateNewTopic &&
      newTopicModelOverride &&
      get().pendingNewTopicLlm === newTopicModelOverride
    )
      get().setPendingNewTopicLlm(undefined);

    if (data?.topics) {
      finalTopicId = data.topicId;

      if (!context.isolatedTopic) {
        if (optimisticTopic && isOptimisticTopicActive() && data.topicId) {
          resolveOptimisticTopic(data.topicId, newTopicTitle);
        }
        const pageSize = systemStatusSelectors.topicPageSize(useGlobalStore.getState());
        get().internal_updateTopics(topicListAgentId, {
          groupId: operationContext.groupId,
          items: data.topics.items,
          pageSize,
          total: data.topics.total,
        });

        get().updateOperationMetadata(operationId, { createdTopicId: data.topicId });
      }
    } else if (isCreateNewTopic && data.topicId && !context.isolatedTopic) {
      resolveOptimisticTopic(data.topicId, newTopicTitle);
      get().updateOperationMetadata(operationId, { createdTopicId: data.topicId });
      void Promise.resolve(get().refreshTopic()).catch(console.error);
    } else if (operationContext.topicId) {
      get().internal_dispatchTopic({
        type: 'updateTopic',
        id: operationContext.topicId,
        value: { sortUpdatedAt: Date.now() },
      });
    }

    if (data.createdThreadId) {
      syncCreatedThread(get, operationId, data.createdThreadId, context.sourceMessageId);
    }

    const finalContext = {
      ...operationContext,
      isNew: data.createdThreadId || isCreateNewTopic ? false : operationContext.isNew,
      threadId: finalThreadId,
      topicId: finalTopicId,
    };
    const finalMessageKey = messageMapKey(finalContext);
    migrateTurnContextBuckets(get, {
      currentContextKey,
      finalContext,
      finalMessageKey,
      operationContext,
      willCreateNewTopic,
    });

    data = {
      ...data,
      messages: resolveSendResponseMessages({
        currentMessages: get().messagesMap[finalMessageKey] || [],
        isPartial: !!responseMeta.__isPartialMessages,
        messages: data.messages,
        replacedMessageIds: [tempId, tempAssistantId],
        userMessageId: data.userMessageId,
        userMessageMetadata,
      }),
    };

    get().replaceMessages(data.messages, {
      context: finalContext,
      action: 'sendMessage/serverResponse',
      preserveWorks: true,
    });

    if (isCreateNewTopic && data.topicId) {
      if (context.isolatedTopic) await onTopicCreated?.(data.topicId);
      await leaveBlankConversationBucket(get, operationContext, {
        isolated: context.isolatedTopic,
        topicId: data.topicId,
      });
    }
  } catch (e) {
    console.error(e);
    rollbackOptimisticTopic('sendMessage/rollbackOptimisticTopic');
    if (get().operations[operationId]?.status !== 'cancelled') {
      get().failOperation(operationId, {
        type: e instanceof Error ? e.name : 'unknown_error',
        message: e instanceof Error ? e.message : 'Unknown error',
      });
    }

    restoreComposerAfterFailedSend(e);
  } finally {
    if (!data)
      cleanupTempMessages({
        preserveOptimisticUser: Boolean(optimisticUserMessageId && !notify.hasNotifiedAccepted()),
      });
  }

  if (!data) {
    notify.detachUnacceptedCallerAbort();
    rollbackOptimisticTopic('sendMessage/rollbackOptimisticTopic');
    restoreUnacceptedVoiceMessageContext();
    return;
  }

  rollbackOptimisticTopic('sendMessage/rollbackUnresolvedOptimisticTopic');

  if (abortController.signal.aborted) {
    get().completeOperation(operationId);
    notify.notifyMessagePersisted();

    return {
      assistantMessageId: data.assistantMessageId,
      createdThreadId: data.createdThreadId,
      createdTopicId: isCreatedTopicResponse(data) ? data.topicId : undefined,
      userMessageId: data.userMessageId,
    };
  }

  void sendRunLifecycle
    .afterUserMessagePersisted({
      assistantMessageId: data.assistantMessageId,
      context: operationContext,
      isCreateNewTopic: isCreatedTopicResponse(data),
      messages: data.messages,
      operationId,
      runId: operationId,
      runScope: sendRunScope,
      runtimeType,
      topicId: data.topicId,
    })
    .catch(console.error);

  const execContext = {
    ...operationContext,
    isNew: data.createdThreadId || isCreatedTopicResponse(data) ? false : operationContext.isNew,
    topicId: data.topicId ?? operationContext.topicId,
    threadId: data.createdThreadId ?? operationContext.threadId,
  };

  {
    const msgs = displayMessageSelectors.getDisplayMessagesByKey(messageMapKey(execContext))(get());

    const pendingToolMsgIds = msgs.flatMap((m) => {
      const ids: string[] = [];
      if (m.role === 'tool' && m.pluginIntervention?.status === 'pending') ids.push(m.id);

      const childIds =
        m.children?.flatMap((child) =>
          (child.tools ?? [])
            .filter((tool) => tool.intervention?.status === 'pending' && tool.result_msg_id)
            .map((tool) => tool.result_msg_id!),
        ) ?? [];

      return [...ids, ...childIds];
    });

    for (const msgId of pendingToolMsgIds) {
      get().internal_dispatchMessage({
        id: msgId,
        type: 'updateMessage',
        value: {
          pluginIntervention: { status: 'aborted' },
          content: 'User bypassed this interaction by sending a message directly.',
        },
      });
      void messageService.updateMessagePlugin(
        msgId,
        { intervention: { status: 'aborted' } },
        {
          agentId: execContext.agentId,
          groupId: execContext.groupId,
          threadId: execContext.threadId,
          topicId: execContext.topicId,
        },
      );
    }
  }

  {
    let sendOperationHandedOff = false;
    const handoffSendOperation = () => {
      if (sendOperationHandedOff) return;

      sendOperationHandedOff = true;
      get().completeOperation(operationId);
      notify.notifyMessagePersisted();
    };

    try {
      if (directMentionRoute) {
        const directMentionRun = executeDirectMention(
          {
            context: execContext,
            instruction: message,
            parentOperationId: operationId,
            runtimeType: runtimeType === 'gateway' ? 'gateway' : 'client',
            sourceMessageId: data.assistantMessageId,
            targetAgentId: agentId,
          },
          get,
        );
        handoffSendOperation();
        await directMentionRun;
      } else {
        const displayMessages = displayMessageSelectors
          .getDisplayMessagesByKey(messageMapKey(execContext))(get())
          .filter((item) => !isLocalOnlyMessage(item));

        const injectedManifests = hasMentionedAgents ? [createCallAgentManifest()] : undefined;
        const activeTopicDocumentInitialContext =
          await resolveActiveTopicDocumentInitialContext(execContext);

        const hasInitialContext = hasMentionedAgents || !!injectedManifests;
        const agentRuntimeInitialContext = hasInitialContext
          ? {
              initialContext: {
                ...(hasMentionedAgents ? { mentionedAgents } : undefined),
                ...(injectedManifests ? { injectedManifests } : undefined),
              },
              phase: 'init' as const,
            }
          : undefined;
        const mergedAgentRuntimeInitialContext = mergeAgentRuntimeInitialContexts(
          activeTopicDocumentInitialContext,
          agentRuntimeInitialContext,
        );

        const clientRun = executeClientAgent({
          context: execContext,
          initialContext: mergedAgentRuntimeInitialContext,
          metadata: requestMetadata,
          messages: displayMessages,
          ...(runLlm && { modelOverride: runLlm }),
          parentMessageId: data.assistantMessageId,
          parentMessageType: 'assistant',
          parentOperationId: operationId,
          inPortalThread: !!data.createdThreadId,
          skipCreateFirstMessage: true,
          userMessageId: data.userMessageId,
        });
        handoffSendOperation();
        await clientRun;
      }

      const userFiles = dbMessageSelectors
        .dbUserFiles(get())
        .map((f) => f?.id)
        .filter(Boolean) as string[];

      if (userFiles.length > 0) {
        await getAgentStoreState().addFilesToAgent(userFiles, false);
      }
    } catch (e) {
      console.error(e);
    } finally {
      handoffSendOperation();
    }
  }

  return {
    assistantMessageId: data.assistantMessageId,
    createdThreadId: data.createdThreadId,
    createdTopicId: isCreatedTopicResponse(data) ? data.topicId : undefined,
    userMessageId: data.userMessageId,
  };
};
