import type {
  AgentStreamEvent,
  LlmCancelData,
  LlmExecuteData,
  ToolExecuteData,
  ToolStateChunkData,
} from '@lobechat/agent-gateway-client';
import { isSessionTerminalEvent } from '@lobechat/agent-gateway-client';
import type { ConversationContext, UIChatMessage } from '@lobechat/types';

import { llmRelayExecutor } from '@/services/llmRelay';
import { emitClientAgentSignalSourceEvent } from '@/store/chat/slices/agentRun/actions/lifecycle/agentSignalBridge';
import type { RunScope } from '@/store/chat/slices/agentRun/actions/lifecycle/types';
import type { ChatStore } from '@/store/chat/store';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { readConversationMessages } from '@/utils/conversationMessageRead';

import {
  handleInterventionRequest,
  handleInterventionResponse,
  handleMessagePatch,
  handleStepCompleteOrBackgroundTask,
  handleStepStart,
  handleToolEnd,
  handleToolStart,
} from './stepAndToolHandlers';
import {
  applyLocalRelayOutput,
  handleStreamChunk,
  handleStreamEnd,
  handleStreamStart,
  handleVisibleOutputEnd,
} from './streamHandlers';
import { handleAgentRuntimeEnd, handleErrorEvent } from './terminalHandlers';
import { isToolStateChunkData } from './toolHooks';
import { scheduleToolState } from './toolStateTracker';
import { createTopicRefreshGate } from './topicRefreshGate';
import type {
  CreateGatewayEventHandlerParams,
  GatewayHandlerContext,
  GatewayHandlerState,
} from './types';

/**
 * Fetch messages from DB and replace them in the chat store's dbMessagesMap.
 */
const fetchAndReplaceMessages = async (
  get: () => ChatStore,
  context: ConversationContext,
  options?: {
    isSuperseded?: () => boolean;
    skipWorks?: boolean;
    snapshotGeneration?: { current: number };
  },
): Promise<UIChatMessage[] | undefined> => {
  const skipWorks = options?.skipWorks;
  const snapshotGeneration = options?.snapshotGeneration;
  const started = snapshotGeneration?.current;
  const messages = await readConversationMessages(skipWorks ? { ...context, skipWorks } : context);
  if (options?.isSuperseded?.()) return undefined;
  if (snapshotGeneration && snapshotGeneration.current !== started) return undefined;
  if (snapshotGeneration) snapshotGeneration.current += 1;
  get().replaceMessages(messages, { context, preserveWorks: skipWorks });
  return messages;
};

/**
 * Creates a handler function that processes Agent Gateway events
 * and maps them to the chat store's message update actions.
 */
export const createGatewayEventHandler = (
  get: () => ChatStore,
  params: CreateGatewayEventHandlerParams,
) => {
  const { context, operationId, runLifecycle } = params;
  const gatewayOperationId = params.gatewayOperationId ?? operationId;
  const runtimeType = params.runtimeType ?? 'gateway';

  const emitAgentSignal: typeof emitClientAgentSignalSourceEvent = async (input) => {
    if (context.agentShareId) return undefined;
    return emitClientAgentSignalSourceEvent(input);
  };

  const runScope: RunScope = context.scope === 'sub_agent' ? 'sub_agent' : 'top_level';
  const dispatchContext = { operationId };

  const state: GatewayHandlerState = {
    accumulatedContent: '',
    accumulatedReasoning: '',
    currentAssistantMessageId: params.assistantMessageId,
    hasStreamedContent: false,
    lastMessagePatchRevision: 0,
    lastReasoningSnapshotSeq: 0,
    lastStepStartRevision: 0,
    lastTextSnapshotSeq: 0,
    reasoningOperationId: undefined,
    relayRender: undefined,
    shouldRefreshWorkViews: false,
    snapshotGeneration: { current: 0 },
    terminalState: undefined,
  };

  const refreshGate = createTopicRefreshGate(runtimeType);
  const latestToolStateByCallId = new Map<string, ToolStateChunkData & { operationId: string }>();
  const toolStateBootstrapPromiseByCallId = new Map<string, Promise<void>>();
  const lastAppliedToolStateSeqByCallId = new Map<string, number>();
  const completedToolStateCallIds = new Set<string>();
  const pendingInterventionToolCallIds = new Set<string>();

  const startReasoningIfNeeded = () => {
    if (state.reasoningOperationId) return;
    const { operationId: reasoningOpId } = get().startOperation({
      context: { ...context, messageId: state.currentAssistantMessageId },
      parentOperationId: operationId,
      type: 'reasoning',
    });
    get().associateMessageWithOperation(state.currentAssistantMessageId, reasoningOpId);
    state.reasoningOperationId = reasoningOpId;
  };

  const endReasoningIfNeeded = () => {
    if (!state.reasoningOperationId) return;
    get().completeOperation(state.reasoningOperationId);
    state.reasoningOperationId = undefined;
  };

  let processingChain: Promise<void> = Promise.resolve();
  const enqueue = (fn: () => Promise<void> | void): Promise<void> => {
    processingChain = processingChain.then(fn, fn);
    return processingChain;
  };

  const refreshMessagesFromDb = (options?: { isSuperseded?: () => boolean; skipWorks?: boolean }) =>
    fetchAndReplaceMessages(get, context, {
      ...options,
      snapshotGeneration: state.snapshotGeneration,
    });

  const applyPushedSnapshot = (
    messages: UIChatMessage[],
    snapshotParams: { action?: string; preserveWorks?: boolean },
  ) => {
    state.snapshotGeneration.current += 1;
    get().replaceMessages(messages, { context, ...snapshotParams });
  };

  const writeTopicStatus = (status: 'running' | 'waitingForHuman') => {
    if (!context.topicId) return;
    const statusWrite = get().updateTopicStatus?.({
      agentId: context.agentId,
      groupId: context.groupId,
      ...(context.scope === 'group' || context.scope === 'group_agent'
        ? { scope: context.scope }
        : {}),
      status,
      topicId: context.topicId,
    });
    void statusWrite?.catch((error) => {
      console.error('[gatewayEventHandler] updateTopicStatus failed:', error);
    });
  };

  const getToolMessageByCallId = (toolCallId: string): UIChatMessage | undefined => {
    const messages = get().dbMessagesMap[messageMapKey(context)] ?? [];
    return messages.findLast(
      (message) =>
        message.tool_call_id === toolCallId && message.parentId === state.currentAssistantMessageId,
    );
  };

  const ctx: GatewayHandlerContext = {
    applyPushedSnapshot,
    completedToolStateCallIds,
    context,
    dispatchContext,
    emitAgentSignal,
    endReasoningIfNeeded,
    enqueue,
    gatewayOperationId,
    get,
    getToolMessageByCallId,
    lastAppliedToolStateSeqByCallId,
    latestToolStateByCallId,
    lifecycleEventBase: {
      context,
      operationId,
      runId: operationId,
      runScope,
      runtimeType: 'gateway' as const,
    },
    operationId,
    pendingInterventionToolCallIds,
    refreshGate,
    refreshMessagesFromDb,
    runLifecycle,
    runtimeType,
    startReasoningIfNeeded,
    state,
    toolStateBootstrapPromiseByCallId,
    writeTopicStatus,
  };

  return (event: AgentStreamEvent) => {
    if (state.terminalState) return;

    if ((event.data as { subagent?: unknown } | undefined)?.subagent) return;

    if (event.type === 'stream_chunk' && isToolStateChunkData(event.data)) {
      scheduleToolState(ctx, event.data, event.operationId);
      return;
    }

    if (isSessionTerminalEvent(event)) {
      state.terminalState = event.type === 'error' ? 'error' : 'completed';
      llmRelayExecutor.cancelOperation(event.operationId || gatewayOperationId);
    }

    switch (event.type) {
      case 'stream_start': {
        handleStreamStart(ctx, event);
        break;
      }

      case 'stream_chunk': {
        handleStreamChunk(ctx, event);
        break;
      }

      case 'stream_end': {
        handleStreamEnd(ctx, event);
        break;
      }

      case 'visible_output_end': {
        handleVisibleOutputEnd(ctx);
        break;
      }

      case 'tool_start': {
        handleToolStart(ctx, event);
        break;
      }

      case 'agent_intervention_request': {
        handleInterventionRequest(ctx, event);
        break;
      }

      case 'agent_intervention_response': {
        handleInterventionResponse(ctx, event);
        break;
      }

      case 'step_start': {
        handleStepStart(ctx, event);
        break;
      }

      case 'message_patch': {
        handleMessagePatch(ctx, event);
        break;
      }

      case 'tool_execute': {
        const data = event.data as ToolExecuteData | undefined;
        if (!data) break;
        void get().internal_executeClientTool(data, {
          localOperationId: operationId,
          operationId: gatewayOperationId,
        });
        break;
      }

      case 'llm_execute': {
        const data = event.data as LlmExecuteData | undefined;
        if (!data?.callId || context.agentShareId) break;
        void llmRelayExecutor.execute(data, {
          channelOperationId: event.operationId || gatewayOperationId,
          onOutput: (chunk) => {
            enqueue(() => applyLocalRelayOutput(ctx, data, chunk));
          },
        });
        break;
      }

      case 'llm_cancel': {
        const data = event.data as LlmCancelData | undefined;
        if (data?.callId) llmRelayExecutor.cancel(data);
        break;
      }

      case 'tool_end': {
        handleToolEnd(ctx, event);
        break;
      }

      case 'background_task':
      case 'step_complete': {
        handleStepCompleteOrBackgroundTask(ctx, event);
        break;
      }

      case 'agent_runtime_end': {
        handleAgentRuntimeEnd(ctx, event);
        break;
      }

      case 'notify_update': {
        enqueue(async () => {
          await refreshMessagesFromDb().catch(console.error);
        });
        break;
      }

      case 'error': {
        handleErrorEvent(ctx, event);
        break;
      }
    }
  };
};
