import type { AgentStreamEvent } from '@lobechat/agent-gateway-client';
import {
  type MainAgentIntent,
  type MainAgentReduceCtx,
  reduceMainAgent,
  type SubagentIntent,
} from '@lobechat/heterogeneous-agents';
import {
  type ChatToolPayload,
  type MessageMapScope,
  type ModelUsage,
  type UIChatMessage,
} from '@lobechat/types';
import { stampServerDefaultHeterogeneousReport } from '@lobechat/types';
import { createNanoId } from '@lobechat/utils';

import { notifyDesktopHumanApprovalRequired } from '@/store/chat/utils/desktopNotification';

import { dispatchInterventionState } from '../../../entries/interventionProjection';
import { writeBackgroundTaskSnapshot } from '../backgroundTasks';
import { toHeterogeneousAgentMessageError } from '../heteroMessageError';
import { preserveSkippedIntervention } from '../interventionAck';
import type { ToolMessageUpdateOperation } from '../messageWriteBatcher';
import type { HeteroRunContext, HeteroRunState } from './types';
import { generateThreadId, type HeteroRunHelpers } from './utils';

export const createMainIntentApplier = (deps: {
  applySubagentIntent: (intent: SubagentIntent) => Promise<void>;
  ctx: HeteroRunContext;
  helpers: HeteroRunHelpers;
  state: HeteroRunState;
}) => {
  const { applySubagentIntent, ctx, helpers, state } = deps;
  const {
    adapterType,
    claimToolStateSnapshot,
    context,
    get,
    messageWriteBatcher,
    messageWriteCtx,
    operationId,
    pendingCreateLedger,
    serverDefaultConfiguredModel,
    shellWorkScan,
  } = ctx;

  // The persisted row owns the thread for bridge transitions as well as tool results.
  const applyMainIntent = async (intent: MainAgentIntent) => {
    switch (intent.kind) {
      case 'updateBackgroundTask': {
        const toolMsgId = state.toolMsgIdByCallId.get(intent.toolCallId);
        if (!toolMsgId || !state.mainToolCallIds.has(intent.toolCallId)) return;
        writeBackgroundTaskSnapshot(get, messageWriteBatcher, {
          messageWriteCtx,
          operationId,
          task: intent.backgroundTask,
          toolMessageId: toolMsgId,
        });
        return;
      }
      case 'setToolIntervention': {
        const toolMsgId = state.toolMsgIdByCallId.get(intent.toolCallId);
        if (!toolMsgId) throw new Error(`Missing intervention tool: ${intent.toolCallId}`);
        await messageWriteBatcher.flush('before-intervention');
        const threadId = state.toolThreadIdByCallId.get(intent.toolCallId);
        const interventionContext = threadId
          ? { ...context, scope: 'thread' as MessageMapScope, threadId }
          : context;
        const previous = helpers
          .getCurrentFrontendMessages(interventionContext)
          .find((msg) => msg.id === toolMsgId);
        const intervention = preserveSkippedIntervention(
          intent.intervention,
          previous?.pluginIntervention,
        );
        const writeContext = threadId
          ? { context: interventionContext, operationId }
          : { operationId };
        // Every tab's global approval island reads this shared projection.
        dispatchInterventionState(get, toolMsgId, intervention, writeContext);
        await get().optimisticUpdateMessagePlugin(toolMsgId, { intervention }, writeContext);
        if (intent.transition === 'pending') {
          helpers.writeTopicStatus('waitingForHuman');
          void notifyDesktopHumanApprovalRequired(get, context);
        } else if (
          ![...state.mainState.interventionsByCallId].some(
            ([id, item]) => id !== intent.toolCallId && item.intervention.status === 'pending',
          )
        ) {
          helpers.writeTopicStatus('running');
        }
        return;
      }

      case 'createAssistant': {
        const createMetadata: Record<string, any> = {
          ...helpers.heteroProvenance(intent.mainMessageId),
        };
        if (intent.signal) createMetadata.signal = intent.signal;
        const messageToCreate = {
          agentId: intent.agentId ?? context.agentId,
          content: '',
          id: intent.messageId,
          ...(Object.keys(createMetadata).length > 0 ? { metadata: createMetadata } : {}),
          model: intent.model,
          parentId: intent.parentId,
          provider: intent.provider,
          role: 'assistant',
          topicId: intent.topicId ?? context.topicId ?? undefined,
        } as any;
        messageWriteBatcher.enqueueCreateMessage(messageToCreate, (err) => {
          console.error('[HeterogeneousAgent] Failed to create step assistant:', err);
          pendingCreateLedger.add(intent.messageId, messageToCreate);
        });
        helpers.createClientRow(intent.messageId, messageToCreate, { operationId });
        // Associate so cancellation / cleanup tracks the new step's message.
        get().associateMessageWithOperation(intent.messageId, operationId);
        return;
      }

      // Durable flush of content/reasoning/model/provider/metadata.
      case 'persistAssistant': {
        const update: Record<string, any> = {};
        if (intent.content !== undefined) update.content = intent.content;
        if (intent.reasoning !== undefined) update.reasoning = { content: intent.reasoning };
        if (intent.model) update.model = intent.model;
        if (intent.provider) update.provider = intent.provider;
        if (intent.metadata) update.metadata = intent.metadata;
        if (Object.keys(update).length === 0) return;
        messageWriteBatcher.enqueueUpdateMessage(
          intent.messageId,
          update,
          messageWriteCtx,
          (err) => {
            console.error('[HeterogeneousAgent] Failed to flush main assistant:', err);
            helpers.stashMainFlush(intent.messageId, update);
          },
        );
        // Mirror ONLY model/provider into the store: content/reasoning already
        // stream live via the gateway handler's raw stream_chunk forward. The
        // CLI's model has no live path at all — the run's FIRST assistant is
        // already in `dbMessagesMap` when the run starts, so the gateway's
        // stream_start seed insert (its one model→store hop) is skipped for it
        // and the flush above is DB-only. `provider` is already seeded from the
        // agent config; re-stamping it keeps the store and the row identical.
        const liveUpdate: Record<string, any> = {};
        if (intent.model) liveUpdate.model = intent.model;
        if (intent.provider) liveUpdate.provider = intent.provider;
        if (Object.keys(liveUpdate).length > 0) {
          get().internal_dispatchMessage(
            { id: intent.messageId, type: 'updateMessage', value: liveUpdate },
            { operationId },
          );
        }
        return;
      }

      // No-op ON PURPOSE — not dead code. Main-agent live token UI is already
      // driven by forwarding the RAW stream_chunk to the gateway `eventHandler`
      // (see handleStreamEvent: it dispatches into `messagesMap` for live
      // display). Applying streamContent here too would be a redundant double
      // write. (Contrast the SUBAGENT interpreter, whose `streamContent` DOES
      // update the thread bucket — subagent events are dropped before the
      // gateway forward, so the intent is their only live-UI path.)
      // Verified: in-memory content streams 3→…→N while the op runs; the durable
      // write still lands via persistAssistant / persistToolBatch.
      case 'streamContent': {
        return;
      }

      case 'persistToolBatch': {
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

        const buildToolMessage = (x: (typeof intent.tools)[number]) => {
          const toolMetadata = helpers.heteroProvenance(state.mainState.currentMainMessageId);
          return {
            agentId: context.agentId,
            content: '',
            id: x.toolMessageId,
            ...(Object.keys(toolMetadata).length > 0 ? { metadata: toolMetadata } : {}),
            parentId: intent.assistantMessageId,
            plugin: {
              apiName: x.payload.apiName,
              arguments: x.payload.arguments,
              identifier: x.payload.identifier,
              type: x.payload.type as ChatToolPayload['type'],
            },
            role: 'tool',
            tool_call_id: x.payload.id,
            topicId: context.topicId ?? undefined,
          } as any;
        };

        // The ledger always carries the phase-3 shape: by the time it replays,
        // the tool rows exist, and stashing the phase-1 shape would let a stale
        // `tools[]` (no `result_msg_id`) clobber a phase-3 write that landed.
        const finalAssistantUpdate = buildUpdate(true);

        // Phase 1: pre-register assistant.tools[] (no result_msg_id yet) so the
        // conversation-flow parser finds matching ids the moment tool rows land.
        messageWriteBatcher.enqueueUpdateMessage(
          intent.assistantMessageId,
          buildUpdate(false),
          messageWriteCtx,
          (err) => {
            console.error('[HeterogeneousAgent] Failed to pre-register main tools:', err);
            helpers.stashMainFlush(intent.assistantMessageId, finalAssistantUpdate);
          },
        );

        // Phase 2: create rows for new tools with their pre-allocated ids and
        // register the global lookup so a later tool_result resolves.
        for (const x of intent.tools) {
          if (!x.isNew) continue;
          const toolMsg = buildToolMessage(x);
          messageWriteBatcher.enqueueCreateMessage(toolMsg, (err) => {
            console.error('[HeterogeneousAgent] Failed to create tool message:', err);
            pendingCreateLedger.add(x.toolMessageId, toolMsg);
          });
          state.toolMsgIdByCallId.set(x.payload.id, x.toolMessageId);
          state.mainToolCallIds.add(x.payload.id);
          shellWorkScan.track(x.payload.id, intent.assistantMessageId, x.payload.arguments);
          helpers.createClientRow(x.toolMessageId, toolMsg, { operationId });
        }

        // Phase 3: backfill result_msg_id on assistant.tools[].
        messageWriteBatcher.enqueueUpdateMessage(
          intent.assistantMessageId,
          finalAssistantUpdate,
          messageWriteCtx,
          (err) => {
            console.error('[HeterogeneousAgent] Failed to finalize main tools:', err);
            helpers.stashMainFlush(intent.assistantMessageId, finalAssistantUpdate);
          },
        );
        get().internal_dispatchMessage(
          {
            id: intent.assistantMessageId,
            type: 'updateMessage',
            value: finalAssistantUpdate as Partial<UIChatMessage>,
          },
          { operationId },
        );
        return;
      }

      case 'resolveToolResult': {
        helpers.enqueueMainToolResult(
          intent.toolCallId,
          intent.content,
          intent.isError,
          intent.pluginState,
        );
        const toolMsgId = state.toolMsgIdByCallId.get(intent.toolCallId);
        shellWorkScan.resolve(intent.toolCallId, toolMsgId, intent.isError);
        if (toolMsgId && state.mainToolCallIds.has(intent.toolCallId)) {
          const update: Partial<UIChatMessage> = { content: intent.content };
          if (intent.pluginState) (update as any).pluginState = intent.pluginState;
          if (intent.isError) (update as any).pluginError = { message: intent.content };
          get().internal_dispatchMessage(
            { id: toolMsgId, type: 'updateMessage', value: update },
            { operationId },
          );
        }
        return;
      }

      case 'updateToolState': {
        if (
          !state.mainToolCallIds.has(intent.toolCallId) ||
          state.completedToolStateCallIds.has(intent.toolCallId)
        ) {
          return;
        }

        const toolMsgId = state.toolMsgIdByCallId.get(intent.toolCallId);
        if (!toolMsgId) {
          console.warn(
            '[HeterogeneousAgent] tool_state for unknown main toolCallId:',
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
        messageWriteBatcher.enqueueToolMessageUpdate(toolMsgId, update, messageWriteCtx, (err) => {
          console.error('[HeterogeneousAgent] Failed to persist main tool state:', err);
          if (!state.terminalToolMessageIds.has(toolMsgId)) {
            state.pendingToolFlush.set(toolMsgId, {
              ...state.pendingToolFlush.get(toolMsgId),
              ...update,
            });
          }
        });
        get().internal_dispatchMessage(
          { id: toolMsgId, metadata, type: 'replaceMessagePluginState', value: intent.pluginState },
          { operationId },
        );
        return;
      }

      case 'recordUsage': {
        const update = {
          // Keep usage on the promoted top-level field so the live message UI
          // can render it immediately, before the terminal DB refresh runs.
          usage: intent.usage as ModelUsage,
          // Wholesale metadata overwrite — re-stamp the provenance the
          // createAssistant write put there.
          metadata: helpers.heteroProvenance(state.mainState.currentMainMessageId),
          ...(intent.model && { model: intent.model }),
          ...(intent.provider && { provider: intent.provider }),
        };
        messageWriteBatcher.enqueueUpdateMessage(
          intent.messageId,
          update,
          messageWriteCtx,
          (err) => {
            console.error('[HeterogeneousAgent] Failed to record main usage:', err);
            helpers.stashMainFlush(intent.messageId, update);
          },
        );
        // Same payload into the store so usage + model/provider render live —
        // the subagent interpreter's `recordUsage` already does this via
        // `stream.update`. Dispatching `update` verbatim keeps the store's
        // metadata identical to the row the batcher writes.
        get().internal_dispatchMessage(
          { id: intent.messageId, type: 'updateMessage', value: update as any },
          { operationId },
        );

        helpers.recordQuotaLedgerUsage(intent);
        return;
      }

      // Terminal error: classify the raw wire data here (adapterType lives in
      // the interpreter) and route through the full error-UI routine.
      case 'setError': {
        const messageError = toHeterogeneousAgentMessageError(intent.errorData, adapterType);
        await helpers.persistTerminalError(messageError, { clearContent: intent.clearContent });
        return;
      }
    }
  };

  /**
   * Reduce one event through the shared main-agent coordinator and apply its
   * intents. The reducer returns a mix of main-scoped and (delegated)
   * subagent-scoped intents; route each by whether it carries a `threadId`
   * (subagent) so the existing `applySubagentIntent` stays untouched.
   *
   * Commit-on-success: `mainState` advances only after every intent lands. A
   * throwing intent (only subagent createThread / createMessage rethrow; main
   * intents are best-effort) skips the commit so the next event re-derives —
   * the same resilience `reduceSubagentRuns` relies on. Always invoked inside
   * `persistQueue` so reduce reads the latest committed state and ordering
   * matches arrival.
   */
  const reduceAndApplyMain = async (event: AgentStreamEvent) => {
    // Server-default CLIs report `lobehub/${catalogId}` (older Claude Code
    // sessions used `lobehub-default`). Stamp the catalog id and serving provider
    // onto the message so the usage footer and model-card lookup resolve the real model.
    if (serverDefaultConfiguredModel) {
      const data = stampServerDefaultHeterogeneousReport(event.data, serverDefaultConfiguredModel);
      if (data) event = { ...event, data };
    }

    // Capture the CC-native session id off the stream_start stream so every
    // message persisted below carries the session it belongs to (mirrors the
    // server handler). Stable per run; the copy makes a mid-topic fork visible.
    if (event.type === 'stream_start') {
      const sid = (event.data as { sessionId?: string } | undefined)?.sessionId;
      if (typeof sid === 'string' && sid.length > 0) {
        state.heteroSessionId = sid;
        void helpers.persistResumeSessionId(sid, 'stream_start');
      }
    }

    const reduceCtx: MainAgentReduceCtx = {
      agentId: context.agentId,
      newId: (kind) => (kind === 'thread' ? generateThreadId() : `msg_${createNanoId(18)()}`),
      toolMessageIds: state.toolMsgIdByCallId,
      topicId: context.topicId ?? null,
    };
    const { intents, state: next } = reduceMainAgent(state.mainState, event, reduceCtx);
    try {
      for (const intent of intents) {
        if ('threadId' in intent) await applySubagentIntent(intent as SubagentIntent);
        else await applyMainIntent(intent as MainAgentIntent);
      }
    } catch (err) {
      console.error('[HeterogeneousAgent] Intent failed, run state not advanced:', err);
      return;
    }
    state.mainState = next;
  };

  return { applyMainIntent, reduceAndApplyMain };
};
