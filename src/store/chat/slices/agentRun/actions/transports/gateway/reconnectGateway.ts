import type { AgentStreamEvent } from '@lobechat/agent-gateway-client';
import type { ConversationContext } from '@lobechat/types';

import { aiAgentService } from '@/services/aiAgent';
import { getLlmExecutorDeclarationFor } from '@/services/llmRelay';
import { shareChatService } from '@/services/shareChat';
import { topicService } from '@/services/topic';
import { topicSelectors } from '@/store/chat/selectors';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { isTrpcErrorCode } from '@/utils/trpcError';

import { buildRunLifecycle } from '../../lifecycle/buildRunLifecycle';
import type { RunScope } from '../../lifecycle/types';
import {
  getGatewayServerConfig,
  isSuccessfulGatewayCompletion,
  waitForGatewayConnected,
} from './gatewayConnection';
import { createGatewayEventHandler } from './gatewayEventHandler';
import { createGatewayEventRouter } from './gatewayEventRouter';
import { interruptGatewayTaskOrThrow } from './gatewayStartRequest';
import {
  isRunOverAfterSilentEnd,
  restoreRunningOnSettleConflict,
  retireExternalRow,
} from './gatewayTopicSettlement';
import { gatewayRunOperationMetadata } from './runOperationMetadata';
import * as serverSteerQueue from './serverSteerQueue';
import type {
  ClearLocalRunningOperationParams,
  ContinueClientLlmWaitParams,
  GatewayGetter,
  ReconnectToGatewayOperationParams,
} from './types';

export interface ReconnectGatewayDeps {
  buildMemberHandlerFactory: (
    context: ConversationContext,
    parentOperationId: string,
  ) => (memberOperationId: string) => (event: AgentStreamEvent) => void;
  clearLocalRunningOperation: (params: ClearLocalRunningOperationParams) => boolean;
  get: GatewayGetter;
  reconnectsInFlight: Map<string, Promise<void>>;
  reconnectToGatewayOperation: (params: ReconnectToGatewayOperationParams) => Promise<void>;
}

export const continueClientLlmWaitAction = async (
  deps: Pick<ReconnectGatewayDeps, 'get' | 'reconnectToGatewayOperation'>,
  params: ContinueClientLlmWaitParams,
): Promise<boolean> => {
  const { get, reconnectToGatewayOperation } = deps;
  const { agentId, assistantMessageId, operationId, provider, threadId, topicId } = params;
  const llmExecutor = getLlmExecutorDeclarationFor(provider);
  if (!llmExecutor) return false;

  const isConnected = () => {
    const status = get().gatewayConnections[operationId]?.status;
    return !!status && status !== 'disconnected';
  };
  if (!isConnected() && assistantMessageId && topicId) {
    await reconnectToGatewayOperation({
      agentId,
      assistantMessageId,
      operationId,
      threadId,
      topicId,
      workspaceSlug: params.workspaceSlug,
    });
  }
  const connected = await waitForGatewayConnected(
    () => get().gatewayConnections[operationId]?.status,
  );
  if (!connected) return false;

  const { resumed } = await aiAgentService.resumeClientLlmWait({ llmExecutor, operationId });
  if (resumed && assistantMessageId && agentId && topicId) {
    get().internal_dispatchMessage(
      { id: assistantMessageId, type: 'updateMessage', value: { error: null } },
      { conversationContext: { agentId, threadId, topicId } },
    );
  }
  return resumed;
};

export const reconnectToGatewayOperationAction = (
  deps: ReconnectGatewayDeps,
  params: ReconnectToGatewayOperationParams,
): Promise<void> => {
  const inFlight = deps.reconnectsInFlight.get(params.operationId);
  if (inFlight) return inFlight;

  const attempt = reconnectToGatewayOperationInternal(deps, params).finally(() => {
    deps.reconnectsInFlight.delete(params.operationId);
  });
  deps.reconnectsInFlight.set(params.operationId, attempt);
  return attempt;
};

const reconnectToGatewayOperationInternal = async (
  deps: ReconnectGatewayDeps,
  params: ReconnectToGatewayOperationParams,
): Promise<void> => {
  const { buildMemberHandlerFactory, clearLocalRunningOperation, get } = deps;
  const { agentShareId, assistantMessageId, heteroType, operationId, topicId, scope, threadId } =
    params;

  const agentGatewayUrl = getGatewayServerConfig()?.agentGatewayUrl;
  if (!agentGatewayUrl) return;

  const existingStatus = get().gatewayConnections[operationId]?.status;
  if (existingStatus && existingStatus !== 'disconnected') return;

  const topicCurrentOpId =
    topicSelectors.getTopicById(topicId)(get())?.metadata?.runningOperation?.operationId;
  if (topicCurrentOpId && topicCurrentOpId !== operationId) return;

  const agentId = params.agentId ?? get().activeAgentId;
  const context = {
    agentId,
    ...(agentShareId && { agentShareId }),
    scope: (scope ?? 'main') as ConversationContext['scope'],
    threadId: threadId ?? null,
    topicId,
    workspaceSlug: params.workspaceSlug,
  };

  const markerStartedAt = params.startedAt ? Date.parse(params.startedAt) : Number.NaN;
  const assistantMessage = Object.values(get().messagesMap)
    .flat()
    .find((m) => m.id === assistantMessageId);

  const assistantMessageStart = assistantMessage?.createdAt
    ? new Date(assistantMessage.createdAt).getTime()
    : Number.NaN;

  const startTime = [markerStartedAt, assistantMessageStart].find(Number.isFinite);

  const { operationId: gatewayOpId } = get().startOperation({
    context,
    metadata: {
      ...gatewayRunOperationMetadata({ heteroType, operationId }),
      ...(startTime !== undefined ? { startTime } : {}),
    },
    type: 'execServerAgentRuntime',
  });

  get().associateMessageWithOperation(assistantMessageId, gatewayOpId);
  void serverSteerQueue.restoreServerQueuedMessages(get, context);

  get().onOperationCancel(gatewayOpId, async () => {
    if (agentShareId) {
      await shareChatService
        .interruptTask(agentShareId, topicId, operationId)
        .catch((err) => console.error('[Gateway] share interruptTask failed:', err));
      return;
    }

    await interruptGatewayTaskOrThrow({ operationId });
    await serverSteerQueue.reclaimServerQueuedMessages(get, messageMapKey(context));

    clearLocalRunningOperation({
      agentId: context.agentId,
      operationId,
      status: 'active',
      topicId,
    });
  });

  let token: string;
  try {
    ({ token } = agentShareId
      ? await shareChatService.refreshGatewayToken(agentShareId, topicId)
      : await aiAgentService.refreshGatewayToken(topicId));
  } catch (error) {
    const localOperation = get().operations?.[gatewayOpId];
    if (localOperation && localOperation.status !== 'running') return;

    get().completeOperation(gatewayOpId);

    if (isTrpcErrorCode(error, 'NOT_FOUND')) {
      clearLocalRunningOperation({ operationId, topicId });
      return;
    }
    if (isTrpcErrorCode(error, 'FORBIDDEN')) return;
    throw error;
  }

  const localOperation = get().operations?.[gatewayOpId];
  if (localOperation && localOperation.status !== 'running') return;

  if (get().operations?.[gatewayOpId]?.metadata.terminalReconciled) return;

  const connectionStatus = get().gatewayConnections[operationId]?.status;
  if (connectionStatus && connectionStatus !== 'disconnected') {
    get().completeOperation(gatewayOpId);
    return;
  }

  const topicOpIdAfterRefresh =
    topicSelectors.getTopicById(topicId)(get())?.metadata?.runningOperation?.operationId;
  if (topicOpIdAfterRefresh && topicOpIdAfterRefresh !== operationId) {
    get().completeOperation(gatewayOpId);
    return;
  }

  const eventHandler = createGatewayEventHandler(get, {
    assistantMessageId,
    context,
    gatewayOperationId: operationId,
    operationId: gatewayOpId,
    runLifecycle: buildRunLifecycle(get, {
      context,
      parentMessageId: assistantMessageId,
      parentMessageType: 'assistant',
      runId: gatewayOpId,
      runScope: (context.scope === 'sub_agent' ? 'sub_agent' : 'top_level') as RunScope,
      runtimeType: 'gateway',
    }),
  });

  const eventRouter = createGatewayEventRouter({
    createMemberHandler: buildMemberHandlerFactory(context, gatewayOpId),
    ownerHandler: eventHandler,
    ownerOperationId: operationId,
  });

  get().connectToGateway({
    agentShareId,
    executor: false,
    gatewayUrl: agentGatewayUrl,
    localOperationId: gatewayOpId,
    onEvent: eventRouter,
    onSessionComplete: ({ authFailed, completion, succeeded, terminalReceived }) => {
      if (!terminalReceived) get().completeOperation(gatewayOpId);

      if (!terminalReceived && heteroType !== null) {
        const { agentId } = context;
        if (!agentShareId)
          retireExternalRow(get, clearLocalRunningOperation, { agentId, operationId, topicId });
        return;
      }

      const effectiveSucceeded = isSuccessfulGatewayCompletion({
        authFailed,
        completion,
        succeeded,
      });

      const viewing = get().activeTopicId === topicId;
      const settle = agentShareId
        ? undefined
        : topicService.settleRunningOperation(
            topicId,
            operationId,
            viewing || !effectiveSucceeded ? 'active' : 'unread',
          );
      const settledWithoutMarker = clearLocalRunningOperation({
        agentId: context.agentId,
        operationId,
        status: viewing || !effectiveSucceeded ? 'active' : undefined,
        topicId,
      });
      restoreRunningOnSettleConflict(get, settle, settledWithoutMarker, {
        agentId: context.agentId,
        topicId,
      });
    },
    onSilentEnd: () =>
      isRunOverAfterSilentEnd({
        agentShareId,
        heteroType,
        serverOperationId: operationId,
        topicId,
      }),
    operationId,
    resumeOnConnect: true,
    token,
    topicId,
  });
};
