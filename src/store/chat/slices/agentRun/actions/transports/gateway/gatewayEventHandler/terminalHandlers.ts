import type { AgentStreamEvent } from '@lobechat/agent-gateway-client';
import { normalizeHeterogeneousMessageError } from '@lobechat/heterogeneous-agents/errors';
import { normalizeChatMessageError } from '@lobechat/model-runtime/errors';
import { isClientLlmWaitableError } from '@lobechat/types';

import { messageService } from '@/services/message';
import { workService } from '@/services/work';
import { operationSelectors } from '@/store/chat/slices/operation/selectors';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';

import {
  findTerminalAssistantError,
  isCompletedRuntimeEnd,
  resolveRuntimeEndStatus,
} from '../runtimeEndReason';
import type { RuntimeEndData } from './runtimeEndMessages';
import { reconcileRuntimeEndMessages } from './runtimeEndMessages';
import type { GatewayHandlerContext } from './types';

export const handleAgentRuntimeEnd = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  ctx.enqueue(async () => {
    const data = event.data as RuntimeEndData | undefined;

    void ctx.emitAgentSignal({
      payload: {
        agentId: ctx.context.agentId,
        ...(ctx.state.currentAssistantMessageId
          ? {
              anchorMessageId: ctx.state.currentAssistantMessageId,
              assistantMessageId: ctx.state.currentAssistantMessageId,
            }
          : {}),
        operationId: ctx.operationId,
        topicId: ctx.context.topicId ?? undefined,
      },
      sourceId: `${ctx.operationId}:gateway:runtime_end`,
      sourceType: 'client.gateway.runtime_end',
    });
    ctx.get().internal_toggleToolCallingStreaming(ctx.state.currentAssistantMessageId, undefined);
    ctx.endReasoningIfNeeded();

    const isSuperseded = () =>
      operationSelectors.hasNewerConversationOperation(ctx.operationId, ctx.context)(ctx.get());
    const settled = await reconcileRuntimeEndMessages({
      applySnapshot: (messages) =>
        ctx.applyPushedSnapshot(messages, { action: 'gateway/agent_runtime_end' }),
      currentMessages: () => ctx.get().dbMessagesMap[messageMapKey(ctx.context)] ?? [],
      data,
      hasStreamedContent: ctx.state.hasStreamedContent,
      isSuperseded: isSuperseded(),
      lastMessagePatchRevision: ctx.state.lastMessagePatchRevision,
      lastStepStartRevision: ctx.state.lastStepStartRevision,
      refresh: () => ctx.refreshMessagesFromDb({ isSuperseded }),
    });
    ctx.state.lastMessagePatchRevision = settled.lastMessagePatchRevision;
    const { terminalMessages } = settled;

    if (ctx.runtimeType === 'gateway' && ctx.state.shouldRefreshWorkViews) {
      await workService
        .refreshConversationViews(ctx.context.topicId, ctx.context.threadId)
        .catch(console.error);
    }

    if (ctx.runtimeType === 'gateway' && ctx.runLifecycle) {
      const status = resolveRuntimeEndStatus(data?.reason);
      const { requeued } = await ctx.runLifecycle.completeRun({
        ...ctx.lifecycleEventBase,
        status,
      });
      if (status === 'failed') {
        await ctx.runLifecycle.afterRunComplete({
          ...ctx.lifecycleEventBase,
          notification: { error: findTerminalAssistantError(terminalMessages) },
          status,
        });
      } else if (!requeued && status === 'completed') {
        const finalAssistantContent = terminalMessages?.findLast(
          (message) => message.role === 'assistant',
        )?.content;

        await ctx.runLifecycle.afterRunComplete({
          ...ctx.lifecycleEventBase,
          notification: { content: finalAssistantContent || ctx.state.accumulatedContent },
          status,
        });
      }
    } else {
      ctx.get().completeOperation(ctx.operationId);
      const completedOp = ctx.get().operations[ctx.operationId];
      if (completedOp?.context.agentId && isCompletedRuntimeEnd(data?.reason)) {
        ctx.get().markTopicUnread({
          agentId: completedOp.context.agentId,
          groupId: completedOp.context.groupId,
          topicId: completedOp.context.topicId,
        });
      }
    }
  });
};

export const handleErrorEvent = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  ctx.enqueue(async () => {
    const messageError = normalizeHeterogeneousMessageError(normalizeChatMessageError(event.data));

    if (isClientLlmWaitableError(messageError)) {
      ctx.get().internal_toggleToolCallingStreaming(ctx.state.currentAssistantMessageId, undefined);
      ctx.endReasoningIfNeeded();
      await ctx.refreshMessagesFromDb().catch(console.error);
      return;
    }

    const errorMessage = messageError.message;

    void ctx.emitAgentSignal({
      payload: {
        agentId: ctx.context.agentId,
        errorMessage,
        operationId: ctx.operationId,
        topicId: ctx.context.topicId ?? undefined,
      },
      sourceId: `${ctx.operationId}:gateway:error`,
      sourceType: 'client.gateway.error',
    });

    ctx.get().internal_toggleToolCallingStreaming(ctx.state.currentAssistantMessageId, undefined);
    ctx.endReasoningIfNeeded();

    const failedEvent = { ...ctx.lifecycleEventBase, status: 'failed' as const };
    if (ctx.runtimeType === 'gateway' && ctx.runLifecycle) {
      await ctx.runLifecycle.completeRun(failedEvent);
    } else {
      ctx.get().completeOperation(ctx.operationId);
    }

    const updateResult = ctx.context.agentShareId
      ? undefined
      : await messageService
          .updateMessageError(ctx.state.currentAssistantMessageId, messageError, {
            agentId: ctx.context.agentId,
            groupId: ctx.context.groupId,
            threadId: ctx.context.threadId,
            topicId: ctx.context.topicId,
          })
          .catch(console.error);

    if (updateResult?.success && updateResult.messages) {
      ctx.get().replaceMessages(updateResult.messages, { context: ctx.context });
    } else {
      await ctx.refreshMessagesFromDb().catch(console.error);
    }

    ctx.get().internal_dispatchMessage(
      {
        id: ctx.state.currentAssistantMessageId,
        type: 'updateMessage',
        value: {
          error: messageError,
        },
      },
      ctx.dispatchContext,
    );

    const notification = { error: messageError };
    if (ctx.runtimeType === 'gateway') {
      await ctx.runLifecycle?.afterRunComplete({ ...failedEvent, notification });
    }
  });
};
