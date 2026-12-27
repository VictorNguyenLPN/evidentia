import { LOADING_FLAT } from '@lobechat/const';
import type { ChatTopicMetadata, MessageMetadata } from '@lobechat/types';
import { generateEntityId } from '@lobechat/utils';
import { t } from 'i18next';

import { saveDraft } from '@/features/ChatInput/draftStorage';
import { topicService } from '@/services/topic';
import { getAgentStoreState } from '@/store/agent';
import { agentSelectors } from '@/store/agent/selectors';
import {
  resolvePendingSandboxSelection,
  toSandboxTopicMetadata,
} from '@/store/chat/pendingSandboxSelection';
import { getPendingTopicRepos } from '@/store/chat/pendingTopicRepos';
import {
  displayMessageSelectors,
  operationSelectors,
  topicSelectors,
} from '@/store/chat/selectors';
import { buildRunLifecycle } from '@/store/chat/slices/agentRun/actions/lifecycle/buildRunLifecycle';
import type { RunScope } from '@/store/chat/slices/agentRun/actions/lifecycle/types';
import type { ChatStore } from '@/store/chat/store';
import { isLocalOnlyMessage } from '@/store/chat/utils/localMessages';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { snapshotAgentModel, snapshotAgentReasoning } from '@/store/chat/utils/snapshotAgentModel';
import { getElectronStoreState } from '@/store/electron';
import { getFileStoreState } from '@/store/file/store';
import { useUserMemoryStore } from '@/store/userMemory';

import { resolveExistingTopicForRun } from '../resolveExistingTopic';
import { getOptimisticMessageMedia } from './optimisticMessageMedia';
import { resolveSendRunCwd } from './runCwd';
import { showSendErrorInContext } from './sendErrorNotice';
import type {
  OptimisticTopicPlaceholder,
  OptimisticTurnState,
  SendNotificationController,
  SendPreflightData,
} from './types';
import { throwIfSendAborted } from './utils';

export const setupOptimisticTurn = async (
  get: () => ChatStore,
  preflight: SendPreflightData,
  notify: SendNotificationController,
  deferAssistant = false,
): Promise<OptimisticTurnState> => {
  const {
    agencyConfig,
    agentConfig,
    agentId,
    agentState,
    context,
    currentContextKey,
    editorData,
    fileIdList,
    files,
    forceNewTopicFromExisting,
    heterogeneousProvider,
    inheritedTopic,
    inputEditorData,
    inputMessages,
    inputParentId,
    isGatewayMode,
    message,
    mintedTopicId,
    newTopicProject,
    newTopicTitle,
    newTopicWorkingDirectory,
    onPreflightFailure,
    operationContext,
    optimisticUserMessageId,
    ownerAgentId,
    pendingDirectory,
    preserveComposer,
    runtimeType,
    sendOriginActiveAgentId,
    sendOriginActiveGroupId,
    sendOriginActiveTopicId,
    signal,
    targetInputEditor,
    topicListAgentId,
    userMessageMetadata,
    willCreateNewTopic,
    workspaceScoped,
  } = preflight;

  const contextKey = messageMapKey(context);
  const messages = (
    forceNewTopicFromExisting
      ? []
      : (inputMessages ?? displayMessageSelectors.getDisplayMessagesByKey(contextKey)(get()))
  ).filter((item) => !isLocalOnlyMessage(item));

  const lastMessage = messages.findLast((msg) => msg.role !== 'taskCallback') ?? messages.at(-1);

  useUserMemoryStore.getState().setActiveMemoryContext({
    agent: agentSelectors.getAgentMetaById(agentId)(getAgentStoreState()),
    topic: topicSelectors.currentActiveTopic(get()),
    latestUserMessage: lastMessage?.content,
    sendingMessage: message,
  });

  let parentId: string | undefined = forceNewTopicFromExisting ? undefined : inputParentId;
  if (!parentId && lastMessage) {
    parentId = displayMessageSelectors.findLastMessageId(lastMessage.id)(get());
  }

  const tempId = optimisticUserMessageId ?? generateEntityId('messages');
  const tempAssistantId = generateEntityId('messages');
  const steeredTurnStartTime = (userMessageMetadata as Pick<MessageMetadata, 'steer'> | undefined)
    ?.steer
    ? operationSelectors.getLatestAgentRuntimeTurnStartTime(operationContext)(get())
    : undefined;

  const jsonState = preserveComposer
    ? undefined
    : (inputEditorData ?? targetInputEditor?.getJSONState());

  const { operationId, abortController } = get().startOperation({
    type: 'sendMessage',
    context: { ...operationContext, messageId: tempId },
    label: 'Send Message',
    metadata: {
      inThread: !!operationContext.threadId,
      inputEditorTempState: jsonState,
      ...(steeredTurnStartTime === undefined ? {} : { turnStartTime: steeredTurnStartTime }),
    },
  });
  notify.setSendOperationId(operationId);
  get().moveVoiceMessages(context, operationContext);

  const cleanupTempMessages = (options?: { preserveOptimisticUser?: boolean }) => {
    const ids = options?.preserveOptimisticUser ? [tempAssistantId] : [tempId, tempAssistantId];
    get().internal_dispatchMessage({ ids, type: 'deleteMessages' }, { operationId });
  };

  const restoreComposerAfterFailedSend = (error: unknown) => {
    if (preserveComposer || notify.hasNotifiedAccepted()) return;

    const isAbort =
      (abortController.signal.aborted && error === abortController.signal.reason) ||
      (error instanceof Error &&
        (error.message.includes('aborted') || error.name === 'AbortError'));
    if (isAbort) return;

    get().updateOperationMetadata(operationId, {
      inputSendErrorMsg: error instanceof Error ? error.message : 'Unknown error',
    });

    const op = get().operations[operationId];
    if (op?.metadata.inputEditorTempState) {
      targetInputEditor?.setJSONState(op.metadata.inputEditorTempState);
    } else {
      targetInputEditor?.setDocument('markdown', message);
    }

    onPreflightFailure?.();
  };

  const restoreUnacceptedVoiceMessageContext = () => {
    if (!optimisticUserMessageId || notify.hasNotifiedAccepted()) return;

    get().moveVoiceMessages(operationContext, context);
  };

  if (signal) {
    const cancelFromCaller = () => {
      const operation = get().operations[operationId];
      if (notify.hasNotifiedAccepted() || operation?.status !== 'running') return;

      get().cancelOperation(operationId, 'Caller cancelled before message acceptance');
    };

    if (signal.aborted) {
      cancelFromCaller();
    } else {
      signal.addEventListener('abort', cancelFromCaller, { once: true });
      notify.setDetachCallerAbort(() => signal.removeEventListener('abort', cancelFromCaller));
    }
  }
  throwIfSendAborted(signal);

  const sendRunScope: RunScope = operationContext.scope === 'sub_agent' ? 'sub_agent' : 'top_level';
  const sendRunLifecycle = buildRunLifecycle(get, {
    context: operationContext,
    parentMessageId: parentId ?? tempId,
    parentMessageType: 'user',
    runId: operationId,
    runScope: sendRunScope,
    runtimeType,
  });

  const optimisticUserMessage = {
    content: message,
    editorData: editorData ?? undefined,
    files: fileIdList,
    role: 'user' as const,
    agentId: operationContext.agentId,
    topicId: operationContext.topicId ?? undefined,
    threadId: operationContext.threadId ?? undefined,
    ...getOptimisticMessageMedia(files),
    metadata: userMessageMetadata,
  };
  const operationMessageKey = messageMapKey(get().internal_getConversationContext({ operationId }));
  const existingOptimisticUserMessage = get().dbMessagesMap[operationMessageKey]?.find(
    (item) => item.id === tempId && item.role === 'user',
  );

  if (existingOptimisticUserMessage) {
    get().internal_dispatchMessage(
      {
        id: tempId,
        type: 'updateMessage',
        value: {
          ...optimisticUserMessage,
          groupId: operationContext.groupId,
          metadata: {
            ...existingOptimisticUserMessage.metadata,
            ...userMessageMetadata,
            scope: existingOptimisticUserMessage.metadata?.scope,
          },
        },
      },
      { operationId },
    );
  } else {
    get().optimisticCreateTmpMessage(optimisticUserMessage, {
      operationId,
      tempMessageId: tempId,
    });
  }

  const showOptimisticAssistant = () => {
    get().optimisticCreateTmpMessage(
      {
        content: LOADING_FLAT,
        role: 'assistant',
        agentId,
        topicId: operationContext.topicId ?? undefined,
        threadId: operationContext.threadId ?? undefined,
        metadata: operationContext.isSupervisor
          ? { isSupervisor: true, orchestrationRole: 'supervisor' as const }
          : undefined,
      },
      { operationId, tempMessageId: tempAssistantId },
    );
    get().associateMessageWithOperation(tempAssistantId, operationId);
  };
  if (!deferAssistant) showOptimisticAssistant();

  get().associateMessageWithOperation(tempId, operationId);

  const optimisticTopicScope = {
    agentId: topicListAgentId,
    groupId: operationContext.groupId ?? undefined,
  };
  const pendingLlm = get().pendingNewTopicLlm;
  const newTopicModelOverride =
    willCreateNewTopic && !context.topicId && pendingLlm?.agentId === operationContext.agentId
      ? pendingLlm
      : undefined;
  const newTopicModelSnapshot = willCreateNewTopic
    ? newTopicModelOverride
      ? { model: newTopicModelOverride.model, provider: newTopicModelOverride.provider }
      : snapshotAgentModel(operationContext.agentId)
    : undefined;

  // Adopt the minted topic id synchronously with optimistic messages BEFORE post-switch awaits.
  if (mintedTopicId) {
    get().internal_dispatchTopic(
      {
        ...optimisticTopicScope,
        optimistic: true,
        type: 'addTopic',
        value: {
          id: mintedTopicId,
          ...newTopicModelSnapshot,
          ...newTopicProject,
          ...(operationContext.groupId ? {} : { sessionId: operationContext.agentId }),
          title: newTopicTitle,
        },
      },
      'sendMessage/optimisticCreateTopic',
    );
    getFileStoreState().moveChatComposerAttachments(
      messageMapKey({ ...operationContext, topicId: null }),
      currentContextKey,
    );
    await get().switchTopic(mintedTopicId, {
      onlyIfActiveAgentId: sendOriginActiveAgentId,
      onlyIfActiveGroupId: sendOriginActiveGroupId,
      onlyIfActiveTopicIn: [sendOriginActiveTopicId],
      skipRefreshMessage: true,
    });
  }

  const existingTopic = await resolveExistingTopicForRun({
    fetchTopicDetail: (id) => topicService.getTopicDetail(id),
    isHetero: !!heterogeneousProvider,
    storeTopic:
      operationContext.topicId && !willCreateNewTopic
        ? topicSelectors.getTopicById(operationContext.topicId)(get())
        : undefined,
    topicId: willCreateNewTopic ? undefined : operationContext.topicId,
  });
  const currentDeviceId = await getElectronStoreState().resolveGatewayDeviceId();
  const { workingDirectory, workingDirectoryConfig, runCwdDeviceId, runEffectiveTarget } =
    await resolveSendRunCwd({
      agencyConfig,
      chatConfig: agentConfig?.chatConfig,
      currentDeviceId,
      draftWorkingDirectory:
        willCreateNewTopic && agentId === ownerAgentId ? newTopicWorkingDirectory : undefined,
      existingTopic,
      heterogeneousProvider,
      inheritedTopic,
      isGatewayMode,
      legacyAgentWorkingDirectory: agentState.localAgentWorkingDirectoryMap[agentId],
      stagedDirectoryPath: preflight.stagedDirectory?.path,
      workspaceScoped,
    });

  const newTopicDeviceId =
    runEffectiveTarget === 'local' || runEffectiveTarget === 'device' ? runCwdDeviceId : undefined;
  const pendingTopicRepos =
    runtimeType === 'gateway' && willCreateNewTopic && operationContext.agentId
      ? getPendingTopicRepos(operationContext.agentId)
      : [];
  const newTopicReasoningSnapshot = newTopicModelSnapshot
    ? await snapshotAgentReasoning(operationContext.agentId, newTopicModelSnapshot)
    : undefined;
  const workingDirectoryMetadata: ChatTopicMetadata | undefined =
    pendingTopicRepos.length > 0
      ? {
          repos: pendingTopicRepos,
          workingDirectory: pendingTopicRepos[0],
          workingDirectoryConfig: { path: pendingTopicRepos[0], repoType: 'github' },
        }
      : workingDirectory
        ? {
            ...(newTopicDeviceId ? { boundDeviceId: newTopicDeviceId } : {}),
            workingDirectory,
            ...(workingDirectoryConfig ? { workingDirectoryConfig } : {}),
          }
        : newTopicDeviceId
          ? { boundDeviceId: newTopicDeviceId }
          : undefined;
  const pendingSandboxSelection =
    willCreateNewTopic && operationContext.agentId
      ? await resolvePendingSandboxSelection(operationContext.agentId)
      : undefined;
  const sandboxInstanceMetadata = toSandboxTopicMetadata(pendingSandboxSelection);
  const optimisticTopicMetadata =
    newTopicReasoningSnapshot || sandboxInstanceMetadata
      ? {
          ...workingDirectoryMetadata,
          ...sandboxInstanceMetadata,
          ...newTopicReasoningSnapshot,
        }
      : workingDirectoryMetadata;

  const optimisticTopic: OptimisticTopicPlaceholder | undefined = mintedTopicId
    ? {
        id: mintedTopicId,
        ...(optimisticTopicMetadata ? { metadata: optimisticTopicMetadata } : {}),
        ...newTopicModelSnapshot,
        title: newTopicTitle,
      }
    : undefined;
  let optimisticTopicActive = false;

  const resolveOptimisticTopic = (topicId: string, title = optimisticTopic?.title) => {
    const value = {
      ...(optimisticTopic?.metadata ? { metadata: optimisticTopic.metadata } : {}),
      ...(optimisticTopic?.model
        ? { model: optimisticTopic.model, provider: optimisticTopic.provider }
        : {}),
      ...(operationContext.groupId ? {} : { sessionId: operationContext.agentId }),
      title: title || t('defaultTitle', { ns: 'topic' }),
    };
    if (!optimisticTopic || !optimisticTopicActive) {
      get().internal_dispatchTopic(
        { ...optimisticTopicScope, type: 'addTopic', value: { ...value, id: topicId } },
        'sendMessage/reconcileOptimisticTopic/add',
      );
      return;
    }

    get().internal_replaceTopicId({
      ...optimisticTopicScope,
      nextId: topicId,
      previousId: optimisticTopic.id,
      value,
    });
    optimisticTopicActive = false;
  };

  const rollbackOptimisticTopic = (action: string) => {
    if (!optimisticTopic || !optimisticTopicActive) return;

    getFileStoreState().moveChatComposerAttachments(
      currentContextKey,
      messageMapKey({ ...operationContext, topicId: null }),
    );
    if (get().activeTopicId === optimisticTopic.id) {
      const op = get().operations[operationId];
      const sendError = op?.status === 'failed' ? op.metadata.inputSendErrorMsg : undefined;
      if (!notify.hasNotifiedAccepted() && (op?.status === 'cancelled' || sendError) && jsonState) {
        const blankContext = { ...operationContext, topicId: null };
        saveDraft(messageMapKey(blankContext), targetInputEditor?.getJSONState() ?? jsonState);
        if (sendError) showSendErrorInContext(get(), blankContext, sendError);
      }
      void get().switchTopic(null, { skipRefreshMessage: true });
      if (newTopicProject) get().setPendingNewTopicDirectory(pendingDirectory);
    }
    get().internal_dispatchTopic(
      { ...optimisticTopicScope, type: 'deleteTopic', id: optimisticTopic.id },
      action,
    );
    optimisticTopicActive = false;
  };

  if (optimisticTopic) {
    if (optimisticTopic.metadata) {
      get().internal_dispatchTopic(
        {
          ...optimisticTopicScope,
          id: optimisticTopic.id,
          type: 'updateTopic',
          value: { metadata: optimisticTopic.metadata },
        },
        'sendMessage/optimisticTopicMetadata',
      );
    }
    optimisticTopicActive = true;
  }

  return {
    abortController,
    cleanupTempMessages,
    clearOptimisticTopicActive: () => {
      optimisticTopicActive = false;
    },
    existingTopic,
    isOptimisticTopicActive: () => optimisticTopicActive,
    messages,
    newTopicModelOverride,
    newTopicModelSnapshot,
    operationId,
    optimisticTopic,
    optimisticTopicMetadata,
    optimisticTopicScope,
    optimisticUserMessage,
    parentId,
    resolveOptimisticTopic,
    restoreComposerAfterFailedSend,
    restoreUnacceptedVoiceMessageContext,
    rollbackOptimisticTopic,
    sendRunLifecycle,
    sendRunScope,
    showOptimisticAssistant,
    tempAssistantId,
    tempId,
    workingDirectory,
    workingDirectoryConfig,
    workingDirectoryMetadata,
  };
};
