import {
  buildSubagentRunSnapshot,
  rehydrateSubagentRunsState,
  type SubagentIntent,
  type SubagentRunSnapshot,
} from '@lobechat/heterogeneous-agents';
import {
  type ChatToolPayload,
  type MessageMapScope,
  ThreadStatus,
  ThreadType,
  type UIChatMessage,
} from '@lobechat/types';

import { type MessageBatchOperation, messageService } from '@/services/message';
import { threadService } from '@/services/thread';

import type { ToolMessageUpdateOperation } from '../messageWriteBatcher';
import {
  createSubagentStoreDispatcher,
  type SubagentStoreDispatcher,
} from '../subagentStoreDispatcher';
import type { HeteroRunContext, HeteroRunState } from './types';
import { type HeteroRunHelpers, MessageBatchMutationError, mutateMessageBatch } from './utils';

export const rehydrateClientSubagentRuns = async (
  ctx: HeteroRunContext,
  state: HeteroRunState,
): Promise<void> => {
  const { context } = ctx;
  if (!context.topicId) return;

  try {
    const threads = await threadService.getThreads(context.topicId);
    const snapshots: SubagentRunSnapshot[] = [];
    const finalizedParents: string[] = [];

    for (const thread of threads) {
      if (thread.type !== ThreadType.Isolation) continue;
      const parentToolCallId = thread.metadata?.sourceToolCallId;
      if (!parentToolCallId) continue;

      if (thread.status !== ThreadStatus.Processing) {
        finalizedParents.push(parentToolCallId);
        continue;
      }

      const messages = await messageService.getMessages({
        threadId: thread.id,
        topicId: context.topicId,
      });
      const snapshot = buildSubagentRunSnapshot(parentToolCallId, thread.id, messages);
      if (!snapshot) continue;

      for (const message of messages) {
        if (message.role !== 'tool' || !message.tool_call_id) continue;
        state.toolMsgIdByCallId.set(message.tool_call_id, message.id);
        state.toolThreadIdByCallId.set(message.tool_call_id, thread.id);
      }
      snapshots.push(snapshot);
    }

    state.mainState = {
      ...state.mainState,
      subagents: rehydrateSubagentRunsState(snapshots, finalizedParents),
    };
  } catch (err) {
    console.error('[HeterogeneousAgent] Failed to rehydrate client subagent runs:', err);
  }
};

export const createSubagentIntentApplier = (
  ctx: HeteroRunContext,
  state: HeteroRunState,
  helpers: HeteroRunHelpers,
) => {
  const { claimToolStateSnapshot, context, get, operationId, pendingCreateLedger } = ctx;

  /**
   * Invoked by `ensureSubagentRun` once per lazy Thread creation so the
   * UI's thread-list SWR cache refreshes mid-stream. Without this, a new
   * subagent Thread born during an in-flight CC run stays invisible in
   * the sidebar until the user navigates topics / refreshes — they see
   * the main-agent Agent tool_use but no Thread entry linking to the
   * subagent conversation.
   *
   * Fire-and-forget: `refreshThreads` is a no-op when the user has
   * navigated away from the topic, so there's no need to block persist
   * on this call.
   */
  const onSubagentThreadCreated = () => {
    const refresh = get().refreshThreads;
    if (typeof refresh === 'function') refresh().catch(console.error);
  };

  /**
   * Open the per-spawn sub-operation that carries the subagent Thread's
   * `ConversationContext` (threadId + scope='thread'), then build a
   * dispatcher bound to that sub-op's id. This routes every create /
   * update through the standard `internal_getConversationContext` ->
   * `messageMapKey` resolution path the main agent already uses, so no
   * per-dispatch threadId override is needed at the store boundary.
   *
   * Lifecycle: the sub-op is a child of the main `operationId` (so
   * cancellation cascades + cleanup are free). It's marked completed
   * on the coordinator's `finalizeThread` intent — fired when the spawn's
   * tool_result arrives on main, and again via the `onComplete` orphan drain
   * for any spawn whose tool_result never landed (CLI crash, abort).
   */
  const beginSubagentRun = (
    threadId: string,
  ): { stream: SubagentStoreDispatcher; subOperationId: string } => {
    const subOp = get().startOperation({
      context: { ...context, scope: 'thread' as MessageMapScope, threadId },
      parentOperationId: operationId,
      type: 'subagentThread',
    });
    return {
      stream: createSubagentStoreDispatcher(get, { operationId: subOp.operationId }),
      subOperationId: subOp.operationId,
    };
  };

  const getSubagentThread = (threadId: string) => {
    const existing = state.subagentThreads.get(threadId);
    if (existing) return existing;

    const created = beginSubagentRun(threadId);
    state.subagentThreads.set(threadId, created);
    return created;
  };

  /**
   * Mark a per-spawn sub-operation completed. Wrapper around
   * `completeOperation` so the coordinator interpreter (`finalizeThread`)
   * stays free of store coupling. Idempotent: `completeOperation` on an
   * already-completed op is a no-op.
   */
  const completeSubagentOp = (subOperationId: string) => {
    get().completeOperation(subOperationId);
  };

  /**
   * Apply ONE coordinator intent against the renderer's surfaces: DB via
   * `messageService` / `threadService` AND the thread-scoped store dispatcher
   * (so the Thread view streams in step with the DB, exactly as the standalone
   * helpers used to). Best-effort per op (errors logged), mirroring the prior
   * persist helpers.
   */
  return async (intent: SubagentIntent) => {
    // Narrows `context.topicId` to `string` for every DB write below (the
    // caller already guards, but this function is a separate closure). All
    // subagent rows are topic-scoped.
    if (!context.topicId) return;

    // Both of these hang off the main assistant row, which may still be sitting in
    // the write batcher (or have failed to write at all). `createThread` is gated
    // as well: its own `sourceMessageId` has no FK, but letting it through against
    // a missing parent just buys an orphan thread whose seed `createMessage` fails
    // a moment later.
    if (intent.kind === 'createThread')
      await pendingCreateLedger.ensureParentPersisted(intent.sourceMessageId);
    if (intent.kind === 'createMessage')
      await pendingCreateLedger.ensureParentPersisted(intent.parentId);

    switch (intent.kind) {
      case 'createThread': {
        try {
          await threadService.createThread({
            id: intent.threadId,
            metadata: {
              operationId,
              sourceToolCallId: intent.sourceToolCallId,
              startedAt: new Date().toISOString(),
              subagentType: intent.subagentType,
            },
            sourceMessageId: intent.sourceMessageId,
            status: ThreadStatus.Processing,
            title: intent.title,
            topicId: context.topicId,
            type: ThreadType.Isolation,
          });
        } catch (err) {
          // Rethrow so `reduceAndApplyMain` skips the state commit — the
          // run stays absent and the next chunk retries the lazy create.
          console.error('[HeterogeneousAgent] Failed to create subagent thread:', err);
          throw err;
        }
        onSubagentThreadCreated();
        // Open the per-spawn sub-op + dispatcher so subsequent intents for this
        // thread route into the Thread's messagesMap bucket.
        state.subagentThreads.set(intent.threadId, beginSubagentRun(intent.threadId));
        return;
      }

      case 'createMessage': {
        const t = getSubagentThread(intent.threadId);
        const subMetadata = helpers.heteroProvenance(intent.subagentMessageId);
        const msg = {
          agentId: intent.agentId ?? undefined,
          content: intent.content,
          id: intent.messageId,
          ...(Object.keys(subMetadata).length > 0 ? { metadata: subMetadata } : {}),
          parentId: intent.parentId,
          role: intent.role,
          threadId: intent.threadId,
          topicId: context.topicId,
        };
        try {
          await mutateMessageBatch([{ message: msg, type: 'createMessage' }]);
        } catch (err) {
          // Rethrow so `reduceAndApplyMain` skips the state commit — the
          // run keeps its pre-create shape and the next event re-emits the
          // turn-boundary / lazy-create with fresh ids.
          console.error('[HeterogeneousAgent] Failed to create subagent message:', err);
          throw err;
        }
        t?.stream.create(msg as UIChatMessage);
        return;
      }

      // Live token-level UI only — no DB write (durable content lands via
      // persistContent / persistToolBatch). Mirrors the old text-chunk path.
      case 'streamContent': {
        const t = getSubagentThread(intent.threadId);
        const value: Partial<UIChatMessage> = {};
        if (intent.content !== undefined) value.content = intent.content;
        if (intent.reasoning !== undefined)
          (value as any).reasoning = { content: intent.reasoning };
        t?.stream.update(intent.messageId, value);
        return;
      }

      case 'persistContent': {
        const t = getSubagentThread(intent.threadId);
        const update: Record<string, any> = {};
        if (intent.content) update.content = intent.content;
        if (intent.reasoning) update.reasoning = { content: intent.reasoning };
        if (Object.keys(update).length === 0) return;
        try {
          await mutateMessageBatch([
            { id: intent.messageId, type: 'updateMessage', value: update },
          ]);
          // Success drains any prior pending flush for this thread.
          state.pendingSubagentFlush.delete(intent.threadId);
          t?.stream.update(intent.messageId, update as Partial<UIChatMessage>);
        } catch (err) {
          // Transient failure: stash the buffer pinned to THIS message id so
          // the onComplete replay retries it against the original turn's
          // assistant — never the terminal row the reducer advanced onto.
          console.error('[HeterogeneousAgent] Failed to flush subagent content:', err);
          state.pendingSubagentFlush.set(intent.threadId, {
            content: intent.content,
            messageId: intent.messageId,
            reasoning: intent.reasoning,
          });
        }
        return;
      }

      case 'persistToolBatch': {
        const t = getSubagentThread(intent.threadId);
        const buildUpdate = (withResult: boolean): Record<string, any> => {
          const update: Record<string, any> = {
            tools: intent.tools.map((x) =>
              withResult ? { ...x.payload, result_msg_id: x.toolMessageId } : { ...x.payload },
            ),
          };
          if (intent.content) update.content = intent.content;
          if (intent.reasoning) update.reasoning = { content: intent.reasoning };
          return update;
        };

        const operations: MessageBatchOperation[] = [
          {
            id: intent.assistantMessageId,
            type: 'updateMessage',
            value: buildUpdate(false),
          },
        ];
        const newToolMessages: Array<{
          message: UIChatMessage;
          operationIndex: number;
          toolCallId: string;
        }> = [];

        for (const x of intent.tools) {
          if (!x.isNew) continue;
          const subToolMetadata = helpers.heteroProvenance(intent.subagentMessageId);
          const toolMsg = {
            agentId: context.agentId,
            content: '',
            id: x.toolMessageId,
            ...(Object.keys(subToolMetadata).length > 0 ? { metadata: subToolMetadata } : {}),
            parentId: intent.assistantMessageId,
            plugin: {
              apiName: x.payload.apiName,
              arguments: x.payload.arguments,
              identifier: x.payload.identifier,
              type: x.payload.type as ChatToolPayload['type'],
            },
            role: 'tool' as const,
            threadId: intent.threadId,
            tool_call_id: x.payload.id,
            topicId: context.topicId,
          };
          operations.push({ message: toolMsg, type: 'createMessage' });
          newToolMessages.push({
            message: toolMsg as UIChatMessage,
            operationIndex: operations.length - 1,
            toolCallId: x.payload.id,
          });
        }
        operations.push({
          id: intent.assistantMessageId,
          type: 'updateMessage',
          value: buildUpdate(true),
        });

        let persistedToolMessages = newToolMessages;
        try {
          await mutateMessageBatch(operations);
        } catch (err) {
          console.error('[HeterogeneousAgent] Failed to persist subagent tool batch:', err);
          if (!(err instanceof MessageBatchMutationError)) return;

          const succeededIndexes = new Set(
            err.result.results?.filter((item) => item.success).map((item) => item.index) ?? [],
          );
          persistedToolMessages = newToolMessages.filter(({ operationIndex }) =>
            succeededIndexes.has(operationIndex),
          );
        }

        for (const { message, toolCallId } of persistedToolMessages) {
          state.toolMsgIdByCallId.set(toolCallId, message.id);
          state.toolThreadIdByCallId.set(toolCallId, intent.threadId);
          t?.stream.create(message);
        }

        // Surface the live assistant tools[] + content into the thread bucket.
        t?.stream.update(intent.assistantMessageId, buildUpdate(true) as Partial<UIChatMessage>);
        return;
      }

      case 'resolveToolResult': {
        const t = getSubagentThread(intent.threadId);
        state.completedToolStateCallIds.add(intent.toolCallId);
        const toolMsgId = state.toolMsgIdByCallId.get(intent.toolCallId);
        if (toolMsgId) {
          state.terminalToolMessageIds.add(toolMsgId);
          state.pendingToolFlush.delete(toolMsgId);
          const update: ToolMessageUpdateOperation['value'] = {
            content: intent.content,
            pluginError: intent.isError ? { message: intent.content } : undefined,
            pluginState: intent.pluginState,
          };
          try {
            await mutateMessageBatch([{ id: toolMsgId, type: 'updateToolMessage', value: update }]);
          } catch (err) {
            console.error('[HeterogeneousAgent] Failed to persist subagent tool result:', err);
            state.pendingToolFlush.set(toolMsgId, update);
          }
          t?.stream.update(toolMsgId, update as Partial<UIChatMessage>);
        }
        return;
      }

      case 'updateToolState': {
        if (state.completedToolStateCallIds.has(intent.toolCallId)) return;

        const t = getSubagentThread(intent.threadId);
        const toolMsgId = state.toolMsgIdByCallId.get(intent.toolCallId);
        if (!toolMsgId) {
          console.warn(
            '[HeterogeneousAgent] tool_state for unknown subagent toolCallId:',
            intent.toolCallId,
          );
          return;
        }

        const metadata = claimToolStateSnapshot(intent.toolCallId, toolMsgId, intent.snapshotSeq);
        if (!metadata) return;

        const update: ToolMessageUpdateOperation['value'] = {
          heterogeneousToolState: {
            operationId,
            snapshotSeq: intent.snapshotSeq,
          },
          pluginState: intent.pluginState,
        };
        try {
          await mutateMessageBatch([{ id: toolMsgId, type: 'updateToolMessage', value: update }]);
        } catch (err) {
          console.error('[HeterogeneousAgent] Failed to persist subagent tool state:', err);
          if (!state.terminalToolMessageIds.has(toolMsgId)) {
            state.pendingToolFlush.set(toolMsgId, {
              ...state.pendingToolFlush.get(toolMsgId),
              ...update,
            });
          }
        }
        t.stream.replacePluginState(toolMsgId, intent.pluginState, metadata);
        return;
      }

      case 'recordUsage': {
        const t = getSubagentThread(intent.threadId);
        const update = {
          // Wholesale metadata overwrite — re-stamp the session + message
          // provenance the createMessage write put there, or usage would wipe it.
          metadata: {
            ...helpers.heteroProvenance(intent.subagentMessageId),
            usage: intent.usage as any,
          },
          ...(intent.model && { model: intent.model }),
          ...(intent.provider && { provider: intent.provider }),
        };
        t?.stream.update(intent.messageId, update as Partial<UIChatMessage>);
        try {
          await messageService.updateMessage(intent.messageId, update, {
            agentId: context.agentId,
            topicId: context.topicId,
          });
        } catch (err) {
          console.error('[HeterogeneousAgent] Failed to record subagent usage:', err);
        }
        // Subagent turns bill the same account as the parent — ledger them too,
        // or a Task-heavy run understates the account and skews calibration.
        helpers.recordQuotaLedgerUsage(intent);
        return;
      }

      case 'finalizeThread': {
        try {
          await threadService.updateThread(intent.threadId, { status: ThreadStatus.Active });
        } catch (err) {
          console.error('[HeterogeneousAgent] Failed to mark subagent thread complete:', err);
        }
        const t = getSubagentThread(intent.threadId);
        if (t) completeSubagentOp(t.subOperationId);
        return;
      }

      case 'reopenThread': {
        try {
          await threadService.updateThread(intent.threadId, { status: ThreadStatus.Processing });
        } catch (err) {
          console.error('[HeterogeneousAgent] Failed to reopen subagent thread:', err);
        }
        // Finalize completed the thread's sub-op; the resumed turns need a live one.
        state.subagentThreads.set(intent.threadId, beginSubagentRun(intent.threadId));
        return;
      }
    }
  };
};
