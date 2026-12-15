import type { AgentStreamEvent } from '@lobechat/agent-gateway-client';
import type { ConversationContext, ExecAgentResult } from '@lobechat/types';

import { aiAgentService } from '@/services/aiAgent';
import { messageService } from '@/services/message';
import { shareChatService } from '@/services/shareChat';
import { topicService } from '@/services/topic';
import { consumePendingSandboxSelection as consumePendingSandboxSelectionDeferred } from '@/store/chat/pendingSandboxSelection';
import { consumePendingTopicRepos as consumePendingTopicReposDeferred } from '@/store/chat/pendingTopicRepos';
import { topicSelectors } from '@/store/chat/selectors';
import { leaveBlankConversationBucket } from '@/store/chat/slices/agentRun/actions/clearBlankBucket';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { topicMapKey } from '@/store/chat/utils/topicMapKey';
import { getFileStoreState } from '@/store/file/store';

import { buildRunLifecycle } from '../../lifecycle/buildRunLifecycle';
import type { RunScope } from '../../lifecycle/types';
import {
  buildExecAppContext,
  resolveDesktopDeviceHints,
  resolveUserInterventionConfig,
} from './execRequest';
import { getGatewayServerConfig, isSuccessfulGatewayCompletion } from './gatewayConnection';
import { createGatewayEventHandler } from './gatewayEventHandler';
import { createGatewayEventRouter } from './gatewayEventRouter';
import { interruptGatewayTaskOrThrow } from './gatewayStartRequest';
import {
  isRunOverAfterSilentEnd,
  restoreRunningOnSettleConflict,
  retireExternalRow,
} from './gatewayTopicSettlement';
import { resolveInitialTopicMetadata } from './initialTopicMetadata';
import { flagQueuedMessagesOnRunStart } from './queuedMessagesFlag';
import { gatewayRunOperationMetadata } from './runOperationMetadata';
import * as serverSteerQueue from './serverSteerQueue';
import type {
  ClearLocalRunningOperationParams,
  ExecuteGatewayAgentParams,
  GatewayGetter,
} from './types';

export interface ExecuteGatewayAgentDeps {
  buildMemberHandlerFactory: (
    context: ConversationContext,
    parentOperationId: string,
  ) => (memberOperationId: string) => (event: AgentStreamEvent) => void;
  clearLocalRunningOperation: (params: ClearLocalRunningOperationParams) => boolean;
  disconnectFromGateway: (operationId: string) => void;
  get: GatewayGetter;
}

export const executeGatewayAgentAction = async (
  deps: ExecuteGatewayAgentDeps,
  params: ExecuteGatewayAgentParams,
): Promise<ExecAgentResult> => {
  const { buildMemberHandlerFactory, clearLocalRunningOperation, disconnectFromGateway, get } =
    deps;
  const {
    clientIds,
    clientOperations,
    context: executionContext,
    fileIds,
    mentionedAgents,
    message,
    messageContext = executionContext,
    metadata,
    newTopicLlm,
    newTopicMetadata,
    onComplete,
    onMessageAccepted,
    onStartRequestSent,
    onTopicCreated,
    optimisticTopic,
    parentMessageId,
    parentOperationId,
    precreatedResult,
    projectId,
    projectWorkingDirectoryId,
    replacesOperationId,
    resumeApproval,
    resumeApprovals,
    resumeToolResult,
    selectedSkillIds,
    selectedToolIds,
    tempMessageIds,
    userMessage,
  } = params;

  const agentGatewayUrl = getGatewayServerConfig()?.agentGatewayUrl;
  if (!agentGatewayUrl) {
    throw new Error('[Gateway] Cannot execute agent: serverConfig.agentGatewayUrl is missing');
  }

  const isCreateNewTopic = !executionContext.topicId;

  const initialTopicMetadata = resolveInitialTopicMetadata({
    callerTopicMetadata: optimisticTopic?.metadata ?? newTopicMetadata,
    isCreateNewTopic,
    repoAgentId: messageContext.agentId,
    sandboxAgentId: executionContext.agentId,
  });

  const abortSignal = parentOperationId
    ? get().getOperationAbortSignal(parentOperationId)
    : undefined;

  const desktopDeviceHints = await resolveDesktopDeviceHints(
    executionContext.agentId,
    executionContext.topicId
      ? topicSelectors.getTopicById(executionContext.topicId)(get())
      : undefined,
  );
  const userInterventionConfig = resolveUserInterventionConfig();

  if (abortSignal?.aborted && !precreatedResult) {
    throw abortSignal.reason ?? new DOMException('Aborted', 'AbortError');
  }

  const agentShareId = executionContext.agentShareId;

  const startRequest = precreatedResult
    ? undefined
    : agentShareId
      ? shareChatService.execAgentTask({
          clientIds,
          fileIds,
          parentMessageId,
          prompt: message,
          resumeApproval,
          resumeApprovals,
          resumeToolResult,
          shareId: agentShareId,
          steer: metadata?.steer,
          topicId: executionContext.topicId,
          userInterventionConfig,
        })
      : aiAgentService.execAgentTask({
          agentId: executionContext.agentId,
          appContext: buildExecAppContext(get, {
            executionContext,
            initialTopicMetadata,
            messageContext,
            newTopicProject: isCreateNewTopic ? { projectId, projectWorkingDirectoryId } : {},
            trigger: metadata?.trigger,
          }),
          clientIds,
          ...desktopDeviceHints,
          clientOperations,
          // Dual-write for servers that predate `userMessage`.
          contextSelections: userMessage?.metadata?.contextSelections,
          fileIds,
          mentionedAgents,
          newTopicLlm: isCreateNewTopic ? newTopicLlm : undefined,
          pageSelections: userMessage?.metadata?.pageSelections,
          parentMessageId,
          prompt: message,
          replacesOperationId,
          resumeApproval,
          resumeApprovals,
          resumeToolResult,
          selectedSkillIds,
          selectedToolIds,
          steer: metadata?.steer,
          trigger: metadata?.trigger,
          userInterventionConfig,
          userMessage,
        });
  if (startRequest) onStartRequestSent?.();
  const serverResult = precreatedResult ?? (await startRequest!);
  const result: ExecAgentResult =
    serverResult.groupMemberContinuation && serverResult.memberOperationId
      ? { ...serverResult, operationId: serverResult.memberOperationId }
      : serverResult;

  try {
    onMessageAccepted?.();
  } catch (error) {
    console.error('[Gateway] onMessageAccepted callback failed:', error);
  }

  if (isCreateNewTopic && result.topicId) {
    try {
      await onTopicCreated?.(result.topicId);
    } catch (error) {
      console.error('[Gateway] onTopicCreated callback failed:', error);
    }
  }

  let hasInterruptedAfterPersistence = false;
  let lateInterruptConfirmed: Promise<boolean> | undefined;
  let topicRefresh: Promise<void> | undefined;
  const interruptIfCancelledAfterPersistence = () => {
    if (!abortSignal?.aborted) return false;

    if (!hasInterruptedAfterPersistence) {
      hasInterruptedAfterPersistence = true;
      if (agentShareId)
        shareChatService
          .interruptTask(agentShareId, result.topicId, result.operationId)
          .catch((err) => console.error('[Gateway] share interruptTask after cancel failed:', err));
      else
        lateInterruptConfirmed = interruptGatewayTaskOrThrow({
          operationId: result.operationId,
          topicId: result.topicId,
        }).then(
          () => true,
          (err) => {
            console.error('[Gateway] interruptTask after cancel failed:', err);
            return false;
          },
        );
    }

    return true;
  };
  let cancelledAfterPersistence = interruptIfCancelledAfterPersistence();

  const resolveThread = <T extends ConversationContext>(context: T): T =>
    result.createdThreadId
      ? { ...context, isNew: false, threadId: result.createdThreadId }
      : context;
  const resolvedExecutionContext = resolveThread({
    ...executionContext,
    topicId: result.topicId,
  });
  const resolvedMessageContext = resolveThread({ ...messageContext, topicId: result.topicId });
  get().moveVoiceMessages(messageContext, resolvedMessageContext);

  if (precreatedResult) {
    try {
      const messages = await messageService.getMessages({
        ...resolvedMessageContext,
        skipWorks: true,
      });
      get().replaceMessages(messages, {
        context: resolvedMessageContext,
        preserveWorks: true,
      });
    } catch (error) {
      console.error('[Gateway] Failed to refresh messages after intervention resolution:', error);
    }
  }

  if (result.createdThreadId) {
    getFileStoreState().moveChatComposerAttachments(
      messageMapKey(messageContext),
      messageMapKey(resolvedMessageContext),
    );

    try {
      const messages = await messageService.getMessages(resolvedMessageContext);
      get().replaceMessages(messages, { context: resolvedMessageContext });
    } catch {
      /* non-critical */
    }
  }

  const failedBeforeStart = result.success === false && result.status === 'error';
  if (!isCreateNewTopic && (cancelledAfterPersistence || failedBeforeStart)) {
    try {
      const messages = await messageService.getMessages(resolvedMessageContext);
      get().replaceMessages(messages, { context: resolvedMessageContext });
    } catch {
      /* non-critical */
    }
  }

  if (isCreateNewTopic && result.topicId) {
    if (messageContext.agentId) {
      consumePendingTopicReposDeferred(messageContext.agentId);
      consumePendingSandboxSelectionDeferred(messageContext.agentId);
    }
    if (optimisticTopic) {
      const topicMetadata = optimisticTopic.metadata ?? initialTopicMetadata;
      get().internal_replaceTopicId({
        agentId: messageContext.agentId,
        groupId: messageContext.groupId,
        nextId: result.topicId,
        previousId: optimisticTopic.id,
        value: {
          ...(topicMetadata ? { metadata: topicMetadata } : {}),
          ...(messageContext.groupId ? {} : { sessionId: messageContext.agentId }),
          title: optimisticTopic.title,
        },
      });
      getFileStoreState().moveChatComposerAttachments(
        messageMapKey({ ...messageContext, topicId: optimisticTopic.id }),
        messageMapKey({ ...messageContext, topicId: result.topicId }),
      );
    }
    try {
      const messages = await messageService.getMessages(resolvedMessageContext);
      get().replaceMessages(messages, { context: resolvedMessageContext });
    } catch {
      /* non-critical */
    }

    await leaveBlankConversationBucket(get, messageContext, {
      isolated: messageContext.isolatedTopic,
      topicId: result.topicId,
    });

    if (!agentShareId)
      topicRefresh = get()
        .refreshTopic(
          topicMapKey({ agentId: messageContext.agentId, groupId: messageContext.groupId }),
        )
        .catch((err) => console.error('[Gateway] refreshTopic after topic creation failed:', err));
  }

  get().moveQueuedMessages(messageMapKey(messageContext), messageMapKey(resolvedMessageContext));
  if (isCreateNewTopic)
    get().moveQueuedMessages(
      messageMapKey({ ...messageContext, topicId: null }),
      messageMapKey(resolvedMessageContext),
    );
  cancelledAfterPersistence = interruptIfCancelledAfterPersistence() || cancelledAfterPersistence;

  if (cancelledAfterPersistence || failedBeforeStart) {
    const { topicId } = result;
    if (lateInterruptConfirmed && topicId) {
      void Promise.all([lateInterruptConfirmed, topicRefresh]).then(([confirmed]) => {
        if (!confirmed) return;
        clearLocalRunningOperation({
          agentId: messageContext.agentId,
          groupId: messageContext.groupId,
          operationId: result.operationId,
          status: 'active',
          topicId,
        });
        if (cancelledAfterPersistence && result.assistantMessageId)
          get().internal_dispatchMessage(
            {
              id: result.assistantMessageId,
              type: 'updateMessageMetadata',
              value: { interruptedMidStream: true },
            },
            { conversationContext: resolvedMessageContext },
          );
      });
    }
    if (parentOperationId) get().completeOperation(parentOperationId);
    return result;
  }

  if (result.topicId && !agentShareId) {
    void get().updateTopicStatus?.({
      agentId: messageContext.agentId,
      groupId: messageContext.groupId,
      status: 'running',
      topicId: result.topicId,
    });
  }

  const { operationId: gatewayOpId } = get().startOperation({
    context: resolvedMessageContext,
    metadata: { heteroAutoRetryAvailable: true, ...gatewayRunOperationMetadata(result) },
    parentOperationId,
    type: 'execServerAgentRuntime',
  });

  flagQueuedMessagesOnRunStart(get, messageMapKey(resolvedMessageContext));
  get().associateMessageWithOperation(result.assistantMessageId, gatewayOpId);

  if (tempMessageIds?.length) {
    for (const tempId of tempMessageIds) {
      get().associateMessageWithOperation(tempId, gatewayOpId);
    }
  }

  if (parentOperationId) get().completeOperation(parentOperationId);

  const continuesGroupMember = !!result.groupMemberContinuation;
  if (result.topicId && !continuesGroupMember) {
    const existingTopic = topicSelectors.getTopicById(result.topicId)(get());
    const staleOpId = existingTopic?.metadata?.runningOperation?.operationId;
    if (staleOpId && staleOpId !== result.operationId) {
      get().internal_dispatchTopic({
        id: result.topicId,
        type: 'updateTopic',
        value: {
          metadata: {
            ...existingTopic?.metadata,
            runningOperation: {
              assistantMessageId: result.assistantMessageId,
              heteroType: result.heteroType,
              operationId: result.operationId,
              startedAt: result.createdAt,
            },
          },
        },
      });
      disconnectFromGateway(staleOpId);
    }
  }

  if (result.heteroType && result.topicId && !agentShareId && !continuesGroupMember) {
    void get()
      .refreshTopicDetail(result.topicId)
      .catch((error) =>
        console.error('[Gateway] Failed to refresh dispatched Topic configuration:', error),
      );
  }

  get().onOperationCancel(gatewayOpId, async () => {
    if (agentShareId) {
      await shareChatService
        .interruptTask(agentShareId, result.topicId, result.operationId)
        .catch((err) => console.error('[Gateway] share interruptTask failed:', err));
      return;
    }

    await interruptGatewayTaskOrThrow({
      operationId: result.operationId,
      topicId: result.topicId,
    });
    await serverSteerQueue.reclaimServerQueuedMessages(get, messageMapKey(resolvedMessageContext));

    if (result.topicId) {
      clearLocalRunningOperation({
        agentId: resolvedMessageContext.agentId,
        groupId: resolvedMessageContext.groupId,
        operationId: result.operationId,
        status: 'active',
        topicId: result.topicId,
      });
    }
  });

  const eventHandler = createGatewayEventHandler(get, {
    assistantMessageId: result.assistantMessageId,
    context: resolvedMessageContext,
    gatewayOperationId: result.operationId,
    operationId: gatewayOpId,
    runLifecycle: buildRunLifecycle(get, {
      context: resolvedMessageContext,
      parentMessageId: result.assistantMessageId,
      parentMessageType: 'assistant',
      runId: gatewayOpId,
      runScope: (resolvedExecutionContext.scope === 'sub_agent' || continuesGroupMember
        ? 'sub_agent'
        : 'top_level') as RunScope,
      runtimeType: 'gateway',
    }),
  });

  const eventRouter = createGatewayEventRouter({
    createMemberHandler: buildMemberHandlerFactory(resolvedMessageContext, gatewayOpId),
    ownerHandler: eventHandler,
    ownerOperationId: result.operationId,
  });

  get().connectToGateway({
    agentShareId,
    executor: true,
    gatewayUrl: agentGatewayUrl,
    localOperationId: gatewayOpId,
    onEvent: eventRouter,
    onSessionComplete: ({ authFailed, completion, succeeded, terminalReceived }) => {
      if (!terminalReceived) get().completeOperation(gatewayOpId);

      if (!terminalReceived && result.heteroType !== null) {
        const { agentId, groupId } = resolvedMessageContext;
        const { operationId, topicId } = result;
        if (topicId && !agentShareId)
          retireExternalRow(get, clearLocalRunningOperation, {
            agentId,
            groupId,
            operationId,
            topicId,
          });
        return;
      }

      const effectiveSucceeded = isSuccessfulGatewayCompletion({
        authFailed,
        completion,
        succeeded,
      });

      if (result.topicId && !continuesGroupMember) {
        const viewing = get().activeTopicId === result.topicId;
        const settle = agentShareId
          ? undefined
          : topicService.settleRunningOperation(
              result.topicId,
              result.operationId,
              viewing || !effectiveSucceeded ? 'active' : 'unread',
            );
        const settledWithoutMarker = clearLocalRunningOperation({
          agentId: resolvedMessageContext.agentId,
          groupId: resolvedMessageContext.groupId,
          operationId: result.operationId,
          status: viewing || !effectiveSucceeded ? 'active' : undefined,
          topicId: result.topicId,
        });
        restoreRunningOnSettleConflict(get, settle, settledWithoutMarker, {
          agentId: resolvedMessageContext.agentId,
          groupId: resolvedMessageContext.groupId,
          topicId: result.topicId,
        });
      }
      onComplete?.();
    },
    onSilentEnd: () =>
      isRunOverAfterSilentEnd({
        agentShareId,
        heteroType: result.heteroType,
        serverOperationId: result.operationId,
        topicId: result.topicId,
      }),
    operationId: result.operationId,
    token: result.token || '',
    topicId: result.topicId,
  });

  return result;
};
