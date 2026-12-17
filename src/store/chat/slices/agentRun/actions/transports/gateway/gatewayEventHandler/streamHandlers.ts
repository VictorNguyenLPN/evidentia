import type {
  AgentStreamEvent,
  LlmExecuteData,
  StreamChunkData,
} from '@lobechat/agent-gateway-client';
import { GroundingSearchSchema } from '@lobechat/types';
import { pickNonEmptyString, toRecord } from '@lobechat/utils/object';

import { llmRelayExecutor } from '@/services/llmRelay';
import type { RelayProtocolChunk } from '@/services/llmRelay/protocolChunks';
import { dbMessageSelectors } from '@/store/chat/slices/message/selectors';

import { applyStreamStartMetadata, insertStreamStartSeeds } from '../streamStartSeed';
import { preserveToolResultMessageIds } from './toolHooks';
import type { GatewayHandlerContext, GatewayMessageLike, HeteroStreamStartData } from './types';

const findNextAssistantMessageId = (
  messages: GatewayMessageLike[] | undefined,
  currentAssistantMessageId: string,
) => {
  if (!messages?.length) return;

  const currentIndex = messages.findIndex((message) => message.id === currentAssistantMessageId);
  if (currentIndex === -1) return;

  for (let index = currentIndex + 1; index < messages.length; index += 1) {
    const message = messages[index];
    if (message.role === 'assistant') {
      return message.id;
    }
  }
};

/**
 * Optimistic render of a relayed attempt this tab executes.
 */
export const applyLocalRelayOutput = (
  ctx: GatewayHandlerContext,
  call: LlmExecuteData,
  chunk: RelayProtocolChunk,
) => {
  const messageId = call.assistantMessageId;
  if (!messageId || ctx.state.terminalState) return;
  if (chunk.type !== 'text' && chunk.type !== 'reasoning') return;
  if (typeof chunk.data !== 'string' || !chunk.data) return;

  if (ctx.state.relayRender?.callId !== call.callId) {
    ctx.state.relayRender = { callId: call.callId, content: '', messageId, reasoning: '' };
  }
  const isCurrent = messageId === ctx.state.currentAssistantMessageId;
  ctx.state.hasStreamedContent = true;

  if (chunk.type === 'text') {
    ctx.state.relayRender.content += chunk.data;
    if (isCurrent) {
      ctx.endReasoningIfNeeded();
      ctx.state.accumulatedContent = ctx.state.relayRender.content;
    }
    ctx
      .get()
      .internal_dispatchMessage(
        { id: messageId, type: 'updateMessage', value: { content: ctx.state.relayRender.content } },
        ctx.dispatchContext,
      );
    return;
  }

  ctx.state.relayRender.reasoning += chunk.data;
  if (isCurrent) {
    ctx.startReasoningIfNeeded();
    ctx.state.accumulatedReasoning = ctx.state.relayRender.reasoning;
  }
  ctx.get().internal_dispatchMessage(
    {
      id: messageId,
      type: 'updateMessage',
      value: { reasoning: { content: ctx.state.relayRender.reasoning } },
    },
    ctx.dispatchContext,
  );
};

export const handleStreamStart = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  ctx.enqueue(async () => {
    const data = event.data as HeteroStreamStartData | undefined;
    const newAssistantMessageId = data?.assistantMessage?.id;

    if (newAssistantMessageId) {
      ctx.state.currentAssistantMessageId = newAssistantMessageId;
      ctx.get().associateMessageWithOperation(ctx.state.currentAssistantMessageId, ctx.operationId);
      ctx.state.hasStreamedContent = true;

      const stored = dbMessageSelectors.getDbMessageById(newAssistantMessageId)(ctx.get());
      if (!stored) {
        if (data?.assistantMessage?.role) {
          insertStreamStartSeeds(ctx.get, data, ctx.context, ctx.dispatchContext);
        } else {
          await ctx.refreshMessagesFromDb({ skipWorks: true }).catch(console.error);
        }
      }
    }

    ctx.endReasoningIfNeeded();

    const localRelay =
      ctx.state.relayRender &&
      ctx.state.relayRender.messageId === ctx.state.currentAssistantMessageId
        ? ctx.state.relayRender
        : undefined;
    ctx.state.accumulatedContent = localRelay?.content ?? '';
    ctx.state.accumulatedReasoning = localRelay?.reasoning ?? '';
    if (localRelay?.content) {
      ctx.get().internal_dispatchMessage(
        {
          id: localRelay.messageId,
          type: 'updateMessage',
          value: { content: localRelay.content },
        },
        ctx.dispatchContext,
      );
    }
    if (localRelay?.reasoning) {
      ctx.get().internal_dispatchMessage(
        {
          id: localRelay.messageId,
          type: 'updateMessage',
          value: { reasoning: { content: localRelay.reasoning } },
        },
        ctx.dispatchContext,
      );
    }
    applyStreamStartMetadata(ctx.get, { context: ctx.context, operationId: ctx.operationId }, data);

    if (!newAssistantMessageId) {
      const messages = await ctx.refreshMessagesFromDb({ skipWorks: true }).catch((error) => {
        console.error(error);
        return undefined;
      });

      if (data?.newStep) {
        const resolvedAssistantMessageId = findNextAssistantMessageId(
          messages as GatewayMessageLike[] | undefined,
          ctx.state.currentAssistantMessageId,
        );

        if (resolvedAssistantMessageId) {
          ctx.state.currentAssistantMessageId = resolvedAssistantMessageId;
          ctx
            .get()
            .associateMessageWithOperation(ctx.state.currentAssistantMessageId, ctx.operationId);
        }
      }
    }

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
        stepIndex: event.stepIndex,
        topicId: ctx.context.topicId ?? undefined,
      },
      sourceId: `${ctx.operationId}:gateway:start:${event.stepIndex}`,
      sourceType: 'client.gateway.stream_start',
    });
  });
};

export const handleStreamChunk = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  ctx.enqueue(async () => {
    const data = event.data as StreamChunkData | undefined;
    if (!data) return;

    if (
      (data.chunkType === 'text' || data.chunkType === 'reasoning') &&
      llmRelayExecutor.ownsCall(data.relayCallId)
    ) {
      return;
    }

    if (data.chunkType === 'text' && data.content) {
      const snapshotSeq =
        data.snapshotMode === 'replace' && typeof data.snapshotSeq === 'number'
          ? data.snapshotSeq
          : undefined;

      if (snapshotSeq !== undefined && snapshotSeq <= ctx.state.lastTextSnapshotSeq) {
        // Redelivered snapshot — already applied.
      } else {
        ctx.endReasoningIfNeeded();
        if (snapshotSeq === undefined) {
          ctx.state.accumulatedContent += data.content;
        } else {
          ctx.state.lastTextSnapshotSeq = snapshotSeq;
          ctx.state.accumulatedContent = data.content;
        }
        ctx.state.hasStreamedContent = true;
        ctx.get().internal_dispatchMessage(
          {
            id: ctx.state.currentAssistantMessageId,
            type: 'updateMessage',
            value: { content: ctx.state.accumulatedContent },
          },
          ctx.dispatchContext,
        );
      }
    }

    if (data.chunkType === 'reasoning' && data.reasoning) {
      const snapshotSeq =
        data.snapshotMode === 'replace' && typeof data.snapshotSeq === 'number'
          ? data.snapshotSeq
          : undefined;

      if (snapshotSeq !== undefined && snapshotSeq <= ctx.state.lastReasoningSnapshotSeq) {
        // Redelivered snapshot — already applied.
      } else {
        ctx.startReasoningIfNeeded();
        if (snapshotSeq === undefined) {
          ctx.state.accumulatedReasoning += data.reasoning;
        } else {
          ctx.state.lastReasoningSnapshotSeq = snapshotSeq;
          ctx.state.accumulatedReasoning = data.reasoning;
        }
        ctx.state.hasStreamedContent = true;
        ctx.get().internal_dispatchMessage(
          {
            id: ctx.state.currentAssistantMessageId,
            type: 'updateMessage',
            value: { reasoning: { content: ctx.state.accumulatedReasoning } },
          },
          ctx.dispatchContext,
        );
      }
    }

    if (data.chunkType === 'grounding') {
      const search = GroundingSearchSchema.safeParse(data.grounding);
      if (search.success) {
        ctx.get().internal_dispatchMessage(
          {
            id: ctx.state.currentAssistantMessageId,
            type: 'updateMessage',
            value: { search: search.data },
          },
          ctx.dispatchContext,
        );
      }
    }

    if (data.chunkType === 'tools_calling' && data.toolsCalling) {
      ctx.endReasoningIfNeeded();
      ctx.state.hasStreamedContent = true;
      const toolsCalling = preserveToolResultMessageIds(
        data.toolsCalling as unknown[],
        dbMessageSelectors.getDbMessageById(ctx.state.currentAssistantMessageId)(ctx.get())?.tools,
      ) as NonNullable<StreamChunkData['toolsCalling']>;

      ctx.get().internal_dispatchMessage(
        {
          id: ctx.state.currentAssistantMessageId,
          type: 'updateMessage',
          value: { tools: toolsCalling },
        },
        ctx.dispatchContext,
      );

      ctx.get().internal_toggleToolCallingStreaming(
        ctx.state.currentAssistantMessageId,
        toolsCalling.map(() => true),
      );

      if ((data as any).toolMessageIds) {
        await ctx.refreshMessagesFromDb({ skipWorks: true }).catch(console.error);
      }
    }
  });
};

export const handleStreamEnd = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  ctx.enqueue(() => {
    const data = toRecord(event.data);
    const finalContent = pickNonEmptyString(data?.finalContent);
    if (finalContent !== undefined) {
      ctx.state.accumulatedContent = finalContent;
      ctx.state.hasStreamedContent = true;
    }
    const processingDuration = data?.processingDuration;
    const hasDuration =
      typeof processingDuration === 'number' &&
      Number.isFinite(processingDuration) &&
      processingDuration >= 0;
    if (finalContent !== undefined || hasDuration) {
      ctx.get().internal_dispatchMessage(
        {
          id: ctx.state.currentAssistantMessageId,
          type: 'updateMessage',
          value: {
            ...(finalContent !== undefined && { content: finalContent }),
            ...(hasDuration && { metadata: { processingDuration } }),
          },
        },
        ctx.dispatchContext,
      );
    }
    ctx.get().internal_toggleToolCallingStreaming(ctx.state.currentAssistantMessageId, undefined);
    ctx.endReasoningIfNeeded();
  });
};

export const handleVisibleOutputEnd = (ctx: GatewayHandlerContext) => {
  ctx.enqueue(() => {
    const stored = dbMessageSelectors.getDbMessageById(ctx.state.currentAssistantMessageId)(
      ctx.get(),
    );
    if (!stored || (ctx.state.accumulatedContent && !stored.content)) return;

    ctx.get().internal_toggleToolCallingStreaming(ctx.state.currentAssistantMessageId, undefined);
    ctx.endReasoningIfNeeded();
    ctx.get().updateOperationMetadata(ctx.operationId, { visibleLoadingDone: true });
  });
};
