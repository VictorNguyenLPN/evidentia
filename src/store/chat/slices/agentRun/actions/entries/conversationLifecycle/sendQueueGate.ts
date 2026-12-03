import { nanoid } from '@lobechat/utils';

import { MAX_CLIENT_OPERATION_SNAPSHOT } from '@/services/aiAgent';
import { operationSelectors } from '@/store/chat/selectors';
import {
  drainQueuedTurn,
  findOrphanedQueueKey,
  sendQueuedTurn,
} from '@/store/chat/slices/agentRun/actions/lifecycle/queuedFollowUp';
import { buildQueuedFollowUpRequest } from '@/store/chat/slices/agentRun/actions/transports/gateway/execRequest';
import {
  canQueueOnServer,
  findServerHeldQueueKey,
  handOffQueuedMessage,
  reclaimServerQueuedMessages,
} from '@/store/chat/slices/agentRun/actions/transports/gateway/serverSteerQueue';
import { findUntrackedHeteroMarker } from '@/store/chat/slices/agentRun/actions/transports/gateway/untrackedHeteroRun';
import { snapshotQueuedFiles } from '@/store/chat/slices/operation/types';
import type { ChatStore } from '@/store/chat/store';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';

import { findRunningBlockingOp } from './queueBlockingOp';
import type { SendNotificationController, SendPreflightData, SendQueueGateReady } from './types';

export const checkAndEnqueueOrDrainTurn = async (
  get: () => ChatStore,
  preflight: SendPreflightData,
  notify: SendNotificationController,
): Promise<{ kind: 'handled' } | { data: SendQueueGateReady; kind: 'proceed' }> => {
  const {
    contextSelections,
    currentContextKey,
    directMentionRoute,
    editorData,
    fileIdList,
    files,
    forceRuntime,
    hasMentionedAgents,
    mentionedAgents,
    message,
    onlyAddUserMessage,
    operationContext,
    optimisticUserMessageId,
    pageSelections,
    queueHead,
    requestTrigger,
    runtimeType,
    selectedSkillIds,
    selectedTools,
    userMessageMetadata,
    willCreateNewTopic,
  } = preflight;

  const queueCandidateKeys = [
    currentContextKey,
    ...(willCreateNewTopic
      ? [
          messageMapKey({ ...operationContext, topicId: null }),
          ...get().creatingTopicIds.map((creatingId) =>
            messageMapKey({ ...operationContext, topicId: creatingId }),
          ),
        ].filter((key) => key !== currentContextKey)
      : []),
  ];

  let queueTargetKey = currentContextKey;
  let runningQueueBlockingOp: ReturnType<typeof findRunningBlockingOp>;
  for (const key of queueCandidateKeys) {
    runningQueueBlockingOp = findRunningBlockingOp(get, key, optimisticUserMessageId);
    if (runningQueueBlockingOp) {
      queueTargetKey = key;
      break;
    }
  }

  const queueDrainPending =
    !runningQueueBlockingOp &&
    !onlyAddUserMessage &&
    !queueHead &&
    operationSelectors.isQueueDrainPending(operationContext)(get());

  const canQueue = (key: string) =>
    !onlyAddUserMessage &&
    canQueueOnServer(get, key, {
      context: operationContext,
      isGatewayRun: runtimeType === 'gateway' && !directMentionRoute && !willCreateNewTopic,
    });

  const queueThisSend = (key: string) => {
    const queuedId = nanoid();
    const queueOnServer = canQueue(key);
    get().enqueueMessage(
      key,
      {
        id: queuedId,
        content: message,
        editorData: editorData ?? undefined,
        files: fileIdList,
        filesPreview: snapshotQueuedFiles(files),
        ...(forceRuntime ? { forceRuntime } : {}),
        interruptMode: 'soft',
        metadata: userMessageMetadata,
        createdAt: Date.now(),
        ...(queueOnServer && { serverDelivery: 'appending' as const }),
      },
      runningQueueBlockingOp?.id,
    );
    if (queueOnServer)
      void handOffQueuedMessage(get, key, operationContext, queuedId, () =>
        buildQueuedFollowUpRequest(get, {
          context: operationContext,
          contextSelections,
          fileIds: fileIdList,
          mentionedAgents: hasMentionedAgents ? mentionedAgents : undefined,
          message,
          pageSelections,
          selectedSkillIds,
          selectedToolIds: selectedTools.map((tool) => tool.identifier),
          trigger: requestTrigger,
        }),
      );
    notify.notifyMessageAccepted();
  };

  const untrackedHetero =
    canQueue(currentContextKey) && !!findUntrackedHeteroMarker(get, operationContext);
  if (runningQueueBlockingOp || queueDrainPending || untrackedHetero) {
    queueThisSend(queueTargetKey);
    return { kind: 'handled' };
  }

  await Promise.all(queueCandidateKeys.map((key) => reclaimServerQueuedMessages(get, key)));
  const heldKey = findServerHeldQueueKey(get, queueCandidateKeys);
  if (heldKey && !onlyAddUserMessage) {
    queueThisSend(heldKey);
    return { kind: 'handled' };
  }

  const orphanedQueueKey = findOrphanedQueueKey(get, queueCandidateKeys, willCreateNewTopic);
  if (orphanedQueueKey && !onlyAddUserMessage && !queueHead) {
    get().enqueueMessage(orphanedQueueKey, {
      content: message,
      createdAt: Date.now(),
      editorData: editorData ?? undefined,
      files: fileIdList,
      filesPreview: snapshotQueuedFiles(files),
      ...(forceRuntime ? { forceRuntime } : {}),
      id: nanoid(),
      interruptMode: 'soft',
      metadata: userMessageMetadata,
    });
    const restarted = drainQueuedTurn(get, orphanedQueueKey);
    notify.notifyMessageAccepted();

    setTimeout(() => {
      sendQueuedTurn(get, operationContext, restarted).catch((error: unknown) => {
        console.error('[sendMessage] restarting queued content after Stop failed:', error);
      });
    }, 0);

    return { kind: 'handled' };
  }

  const serverRuntimeOperations = queueCandidateKeys
    .flatMap((key) => get().operationsByContext[key] || [])
    .map((id) => get().operations[id])
    .filter((operation) => operation?.type === 'execServerAgentRuntime');

  const replaceableGatewayOperationId = serverRuntimeOperations.findLast(
    (operation) =>
      operation.status === 'running' &&
      (operation.metadata.isAborting || operation.metadata.visibleLoadingDone),
  )?.metadata.serverOperationId;

  const clientOperations = serverRuntimeOperations
    .filter((operation) => operation.metadata.serverOperationId)
    .slice(-MAX_CLIENT_OPERATION_SNAPSHOT)
    .map((operation) => ({
      isAborting: operation.metadata.isAborting,
      operationId: operation.metadata.serverOperationId!,
      status: operation.status,
      visibleLoadingDone: operation.metadata.visibleLoadingDone,
    }));

  if (onlyAddUserMessage) {
    await get().addUserMessage({
      message,
      fileList: fileIdList,
      metadata: userMessageMetadata,
    });
    notify.notifyMessagePersisted();
    return { kind: 'handled' };
  }

  return {
    data: {
      clientOperations,
      replaceableGatewayOperationId,
    },
    kind: 'proceed',
  };
};
