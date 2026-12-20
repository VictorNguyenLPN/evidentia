import { GoalIdentifier, isGoalPrompt } from '@lobechat/builtin-tool-goal';
import { isDesktop, isHeterogeneousAgentModelId } from '@lobechat/const';
import { type MessageMetadata, resolveAgentAgencyConfig } from '@lobechat/types';
import { generateEntityId } from '@lobechat/utils';
import { t } from 'i18next';

import { getActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { agentService } from '@/services/agent';
import { resolveSelectedSkillsWithContent } from '@/services/chat/mecha/skillPreload';
import { resolveSelectedToolsWithContent } from '@/services/chat/mecha/toolPreload';
import { getAgentStoreState } from '@/store/agent';
import {
  agentByIdSelectors,
  agentSelectors,
  chatConfigByIdSelectors,
} from '@/store/agent/selectors';
import { agentGroupByIdSelectors, getChatGroupStoreState } from '@/store/agentGroup';
import { consumePendingTopicRepos } from '@/store/chat/pendingTopicRepos';
import { topicSelectors } from '@/store/chat/selectors';
import { selectRuntimeType } from '@/store/chat/slices/agentRun/actions/dispatch/agentDispatcher';
import { resolveNewThreadIntent } from '@/store/chat/slices/agentRun/actions/dispatch/newThreadIntent';
import type { ChatStore } from '@/store/chat/store';
import { hasRunningCompressionOperation } from '@/store/chat/utils/compression';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { getElectronStoreState } from '@/store/electron';
import { getUserStoreState } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';
import {
  ensureAgentManagementAccess,
  getRuntimeCanManageAgent,
} from '@/utils/agentManagementAccess';
import {
  applyTopicDeviceBinding,
  getTopicBoundDeviceId,
  resolveWorkspaceScoped,
} from '@/utils/executionTarget';
import { toTitleText } from '@/utils/markdownToTxt';

import { materializeLocalSystemToolSnapshots } from '../../transports/client/localSystemToolSnapshots';
import {
  type CommandSendOverrides,
  hasNonActionContent,
  injectReferTopicNode,
  mergeLocalFileReferences,
  parseGatewaySkillIdsFromEditorData,
  parseLocalFileReferencesFromEditorData,
  parseMentionedAgentsFromEditorData,
  parseSelectedSkillsFromEditorData,
  parseSelectedToolsFromEditorData,
  parseSingleAgentMentionDirectRoute,
  processCommands,
} from '../commandBus';
import { pageConversationNeedsGateway, preparePageConversation } from '../pageConversation';
import { resolveSendProjectRun } from './runCwd';
import type {
  SendMessageWithContextParams,
  SendNotificationController,
  SendPreflightData,
} from './types';
import { throwIfSendAborted } from './utils';

export const createNotificationController = (
  get: () => ChatStore,
  callbacks: {
    onMessageAccepted?: () => void;
    onMessagePersisted?: () => void;
  },
): SendNotificationController => {
  let detachCallerAbort = () => {};
  let hasNotifiedMessageAccepted = false;
  let hasNotifiedMessagePersisted = false;
  let sendOperationId: string | undefined;

  const notifyMessageAccepted = () => {
    if (hasNotifiedMessageAccepted) return;

    hasNotifiedMessageAccepted = true;
    if (sendOperationId) {
      get().updateOperationMetadata(sendOperationId, { inputEditorTempState: null });
    }
    detachCallerAbort();
    try {
      callbacks.onMessageAccepted?.();
    } catch (error) {
      console.error('[sendMessage] onMessageAccepted callback failed:', error);
    }
  };

  const notifyMessagePersisted = () => {
    if (hasNotifiedMessagePersisted) return;

    notifyMessageAccepted();
    hasNotifiedMessagePersisted = true;
    try {
      callbacks.onMessagePersisted?.();
    } catch (error) {
      console.error('[sendMessage] onMessagePersisted callback failed:', error);
    }
  };

  return {
    detachUnacceptedCallerAbort: () => {
      if (!hasNotifiedMessageAccepted) detachCallerAbort();
    },
    hasNotifiedAccepted: () => hasNotifiedMessageAccepted,
    notifyMessageAccepted,
    notifyMessagePersisted,
    setDetachCallerAbort: (detach) => {
      detachCallerAbort = detach;
    },
    setSendOperationId: (operationId) => {
      sendOperationId = operationId;
    },
  };
};

export const prepareSendPreflight = async (
  get: () => ChatStore,
  params: SendMessageWithContextParams,
): Promise<{ kind: 'handled' } | { data: SendPreflightData; kind: 'ready' }> => {
  const {
    editorData: inputEditorData,
    files,
    forceRuntime,
    metadata,
    onlyAddUserMessage,
    contextSelections,
    inputEditor,
    messages: inputMessages,
    firstSendWorktree,
    newTopicWorkingDirectory,
    optimisticUserMessageId,
    parentId: inputParentId,
    pageSelections,
    onPreflightFailure,
    onTopicCreated,
    preserveComposer,
    queueHead,
    signal,
    sourceTopic,
  } = params;
  let { context, message } = params;

  const sendOriginWorkspaceId = getActiveWorkspaceId();
  const sendOriginActiveTopicId = get().activeTopicId || null;
  const sendOriginActiveAgentId = get().activeAgentId ?? null;
  const sendOriginActiveGroupId = get().activeGroupId ?? null;

  let editorData = inputEditorData;
  const { executeClientAgent, mainInputEditor } = get();
  const targetInputEditor = inputEditor === undefined ? mainInputEditor : inputEditor;
  const ownerAgentId = context.agentId;
  const selectedSkills = parseSelectedSkillsFromEditorData(editorData);
  const selectedSkillIds = parseGatewaySkillIdsFromEditorData(editorData);
  const selectedTools = parseSelectedToolsFromEditorData(editorData);
  if (
    isGoalPrompt(message) &&
    !selectedTools.some(({ identifier }) => identifier === GoalIdentifier)
  ) {
    selectedTools.push({ identifier: GoalIdentifier, name: 'Goal' });
  }
  const mentionedAgents = parseMentionedAgentsFromEditorData(editorData);
  const localFileReferences = mergeLocalFileReferences(
    parseLocalFileReferencesFromEditorData(editorData),
  );

  const isCreatingNewThread = context.isNew && context.scope === 'thread';
  const newThread = resolveNewThreadIntent(context);

  if (!ownerAgentId) {
    onPreflightFailure?.();
    return { kind: 'handled' };
  }

  const directMentionRoute = !context.groupId
    ? parseSingleAgentMentionDirectRoute(editorData)
    : undefined;
  const agentId = directMentionRoute?.agent.id ?? ownerAgentId;

  let agentState = getAgentStoreState();
  let agentConfig = agentSelectors.getAgentConfigById(agentId)(agentState);
  if (directMentionRoute && !agentConfig) {
    const targetAgentConfig = await agentService.getAgentConfigById(agentId);
    if (!targetAgentConfig) throw new Error(`Mentioned agent not found: ${agentId}`);

    agentState.internal_dispatchAgentMap(agentId, targetAgentConfig);
    agentState = getAgentStoreState();
    agentConfig = agentSelectors.getAgentConfigById(agentId)(agentState);
  }
  const agent = agentByIdSelectors.getAgentById(agentId)(agentState);
  const currentUserId = userProfileSelectors.userId(getUserStoreState());

  await ensureAgentManagementAccess({
    agentId,
    agentUserId: agent?.userId,
    currentUserId,
    visibility: agent?.visibility,
    workspaceId: agent?.workspaceId,
  });
  const canManage = getRuntimeCanManageAgent({
    agentId,
    agentUserId: agent?.userId,
    currentUserId,
  });
  const usesWorkspaceMemberSelection =
    !!agent?.workspaceId && agent.visibility !== 'private' && !canManage;
  const deviceOverride = agent?.workspaceId
    ? getUserStoreState().workspaceUserPreference.agentDeviceOverrides?.[agentId]
    : undefined;
  const topicBinding = applyTopicDeviceBinding(
    {
      agencyConfig: resolveAgentAgencyConfig(agentConfig?.agencyConfig, deviceOverride, {
        canManage,
        visibility: agent?.visibility,
        workspaceId: agent?.workspaceId,
      }),
      workspaceScoped: resolveWorkspaceScoped(usesWorkspaceMemberSelection, deviceOverride),
    },
    getTopicBoundDeviceId(
      context.topicId ? topicSelectors.getTopicById(context.topicId)(get()) : undefined,
      agentId,
    ),
    getElectronStoreState().gatewayDeviceInfo?.deviceId,
  );
  const { workspaceScoped } = topicBinding;
  let { agencyConfig } = topicBinding;
  const isGatewayMode =
    get().isGatewayModeEnabled(agentId) || pageConversationNeedsGateway(context);
  const boundTopic = context.topicId
    ? topicSelectors.getTopicById(context.topicId)(get())
    : undefined;
  const pendingDirectory = get().pendingNewTopicDirectory;
  const { inheritedTopic, ...projectRun } = await resolveSendProjectRun({
    agencyConfig,
    boundDirectoryId: boundTopic?.projectWorkingDirectoryId,
    context,
    directMentionRoute: !!directMentionRoute && !(agentId === ownerAgentId && firstSendWorktree),
    isGatewayMode,
    ownerAgentId,
    pendingDirectory,
    sourceTopic,
  });
  ({ agencyConfig } = projectRun);
  const { newTopicProject, stagedDirectory, stagedProjectId } = projectRun;
  if (stagedDirectory) consumePendingTopicRepos(ownerAgentId);

  const heterogeneousProvider =
    agencyConfig?.heterogeneousProvider ??
    (!isGatewayMode && isHeterogeneousAgentModelId(agentConfig?.model)
      ? { type: agentConfig.model }
      : undefined);
  const runtimeType = selectRuntimeType({
    boundDeviceId: agencyConfig?.boundDeviceId,
    executionTarget: agencyConfig?.executionTarget,
    heterogeneousProvider,
    isGatewayMode,
    isWorkspaceAgent: !!agent?.workspaceId,
    parentRuntime: forceRuntime,
    workspaceScoped,
  });

  const commandOverrides: CommandSendOverrides = processCommands({
    message,
    editorData,
    files,
    onlyAddUserMessage,
    context,
    messages: inputMessages,
    parentId: inputParentId,
    pageSelections,
    contextSelections,
  });

  if (commandOverrides.triggerCompression) {
    const compressContext = { ...context };
    if (
      compressContext.topicId &&
      !hasRunningCompressionOperation(Object.values(get().operations), compressContext)
    ) {
      await get().executeCompression(compressContext, '');
    }
    return { kind: 'handled' };
  }

  let forceNewTopicFromExisting = false;
  if (commandOverrides.forceNewTopic) {
    const hasFilesForNewTopic = files && files.length > 0;
    if (!hasNonActionContent(editorData) && !hasFilesForNewTopic) {
      await get().switchTopic(null);
      return { kind: 'handled' };
    }

    if (context.topicId) {
      const originalTopic = topicSelectors.getTopicById(context.topicId)(get());
      const topicTitle = originalTopic?.title || '';
      const referTag = `<refer_topic name="${topicTitle}" id="${context.topicId}" />`;
      message = `${referTag}\n${message}`;
      editorData = injectReferTopicNode(editorData, context.topicId, topicTitle);
      forceNewTopicFromExisting = true;
    }
    context = { ...context, topicId: undefined };
  }

  let isGroupSupervisor = false;
  if (context.groupId) {
    const group = agentGroupByIdSelectors.groupById(context.groupId)(getChatGroupStoreState());
    isGroupSupervisor = group?.supervisorAgentId === agentId;
  }
  const hasMentionedAgents = !context.groupId && !directMentionRoute && mentionedAgents.length > 0;

  const activePageDocumentId = await preparePageConversation(context);

  const willCreateNewTopic = !context.topicId;
  const mintedTopicId =
    willCreateNewTopic && !context.isolatedTopic ? generateEntityId('topics') : undefined;

  const operationContext = {
    ...context,
    agentId: ownerAgentId,
    ...(isCreatingNewThread && { threadId: undefined }),
    ...(isGroupSupervisor && { isSupervisor: true, orchestrationRole: 'supervisor' as const }),
    ...(activePageDocumentId ? { documentId: activePageDocumentId } : {}),
    ...(mintedTopicId ? { topicId: mintedTopicId } : {}),
  };

  const fileIdList = files?.map((f) => f.id);
  const isLocalSystemEnabled =
    chatConfigByIdSelectors.isLocalSystemEnabledById(agentId)(getAgentStoreState());
  const canMaterializeLocalFiles =
    isDesktop &&
    localFileReferences.length > 0 &&
    !metadata?.localSystemToolSnapshots?.length &&
    (!!heterogeneousProvider || isLocalSystemEnabled);
  const localSystemToolSnapshots = canMaterializeLocalFiles
    ? await materializeLocalSystemToolSnapshots(localFileReferences).catch((error) => {
        onPreflightFailure?.();
        throw error;
      })
    : [];
  const userMessageMetadata =
    metadata ||
    contextSelections?.length ||
    pageSelections?.length ||
    localSystemToolSnapshots.length
      ? {
          ...metadata,
          ...(contextSelections?.length ? { contextSelections } : undefined),
          ...(pageSelections?.length ? { pageSelections } : undefined),
          ...(localSystemToolSnapshots.length ? { localSystemToolSnapshots } : undefined),
        }
      : undefined;

  const enrichedSelectedSkills = await resolveSelectedSkillsWithContent({
    message,
    selectedSkills,
  }).catch((error) => {
    onPreflightFailure?.();
    throw error;
  });
  const enrichedSelectedTools = resolveSelectedToolsWithContent({
    message,
    selectedTools,
  });
  const requestTrigger = (metadata as Pick<MessageMetadata, 'trigger'> | undefined)?.trigger;
  const requestMetadata = requestTrigger ? { trigger: requestTrigger } : undefined;

  throwIfSendAborted(signal);

  const hasFile = !!fileIdList && fileIdList.length > 0;
  if (!message && !hasFile && !contextSelections?.length && !pageSelections?.length) {
    onPreflightFailure?.();
    return { kind: 'handled' };
  }

  const currentContextKey = messageMapKey(operationContext);
  const newTopicTitle = toTitleText(message).slice(0, 80) || t('defaultTitle', { ns: 'topic' });
  const topicListAgentId =
    operationContext.groupId && operationContext.scope === 'group'
      ? undefined
      : operationContext.agentId;

  return {
    data: {
      agencyConfig,
      agentConfig,
      agentId,
      agentState,
      context,
      contextSelections,
      currentContextKey,
      directMentionRoute,
      editorData,
      enrichedSelectedSkills,
      enrichedSelectedTools,
      executeClientAgent,
      fileIdList,
      files,
      firstSendWorktree,
      forceNewTopicFromExisting,
      forceRuntime,
      hasMentionedAgents,
      heterogeneousProvider,
      inheritedTopic,
      inputEditorData,
      inputMessages,
      inputParentId,
      isGatewayMode,
      localFileReferences,
      mentionedAgents,
      message,
      mintedTopicId,
      newThread,
      newTopicProject,
      newTopicTitle,
      newTopicWorkingDirectory,
      onlyAddUserMessage,
      onPreflightFailure,
      onTopicCreated,
      operationContext,
      optimisticUserMessageId,
      ownerAgentId,
      pageSelections,
      pendingDirectory,
      preserveComposer,
      queueHead,
      requestMetadata,
      requestTrigger,
      runtimeType,
      selectedSkillIds,
      selectedTools,
      sendOriginActiveAgentId,
      sendOriginActiveGroupId,
      sendOriginActiveTopicId,
      sendOriginWorkspaceId,
      signal,
      sourceTopic,
      stagedDirectory,
      stagedProjectId,
      targetInputEditor,
      topicListAgentId,
      userMessageMetadata,
      willCreateNewTopic,
      workspaceScoped,
    },
    kind: 'ready',
  };
};
