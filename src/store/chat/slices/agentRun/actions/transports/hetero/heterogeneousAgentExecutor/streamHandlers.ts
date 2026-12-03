import type { AgentStreamEvent } from '@lobechat/agent-gateway-client';
import type { HeterogeneousAgentSessionError } from '@lobechat/electron-client-ipc';

import { messageService } from '@/services/message';

import { isCompletedRuntimeEnd } from '../../gateway/runtimeEndReason';
import {
  shouldSuppressTerminalErrorEcho,
  toHeterogeneousAgentMessageError,
} from '../heteroMessageError';
import { applyLocalModeReport } from '../localRunControls';
import { waitForPersistQueue } from '../persistQueue';
import type { HeteroRunContext, HeteroRunState } from './types';
import {
  HETERO_TERMINAL_EVENT_GRACE_TIMEOUT_MS,
  type HeteroRunHelpers,
  markSkipMessageFetch,
  toStreamRetryMetadata,
} from './utils';

export const createHeteroStreamHandlers = (deps: {
  ctx: HeteroRunContext;
  helpers: HeteroRunHelpers;
  reduceAndApplyMain: (event: AgentStreamEvent) => Promise<void>;
  retryWithoutResume: (error: unknown) => boolean;
  state: HeteroRunState;
}) => {
  const { ctx, helpers, reduceAndApplyMain, retryWithoutResume, state } = deps;
  const {
    adapterType,
    context,
    eventHandler,
    get,
    isAborted,
    messageWriteBatcher,
    messageWriteCtx,
    operationId,
    runLifecycle,
    runScope,
    shellWorkScan,
  } = ctx;

  // ─── Debug tracing (dev only) ───
  const trace: Array<{ event: AgentStreamEvent; timestamp: number }> = [];
  if (typeof window !== 'undefined') {
    (window as any).__HETERO_AGENT_TRACE = trace;
  }

  /**
   * Process a single `AgentStreamEvent` from main. As of phase 0,
   * main runs the adapter and `toStreamEvent` itself, so each IPC arrival
   * carries exactly one already-stamped `AgentStreamEvent` (no per-line
   * batch). Per-event branches still mirror the pre-Phase-0 inner loop.
   */
  const onStreamEvent = (event: AgentStreamEvent) => {
    // Once the user cancels, drop any trailing events the CLI emits before
    // exit so they don't leak into DB writes.
    if (isAborted()) return;

    // Record for debugging
    trace.push({ event, timestamp: Date.now() });

    if (event.type === 'stream_retry') {
      get().updateOperationMetadata?.(operationId, {
        streamRetry: toStreamRetryMetadata(event, adapterType),
      });
      return;
    }

    if (get().operations?.[operationId]?.metadata?.streamRetry) {
      get().updateOperationMetadata?.(operationId, { streamRetry: undefined });
    }

    // Requests, ACKs and tool/runtime completion share one state machine so a missing
    // bridge response cannot leave a completed question pending. A settled one frees steers.
    if (
      event.type === 'agent_intervention_request' ||
      event.type === 'agent_intervention_response'
    ) {
      state.persistQueue = state.persistQueue
        .then(() => reduceAndApplyMain(event))
        .then(() => state.localSteer?.pump());
      return;
    }

    if (event.type === 'tool_start') {
      const toolCallId = (event.data as { toolCallId?: unknown } | undefined)?.toolCallId;
      if (typeof toolCallId === 'string') {
        // Keep lifecycle changes on the same FIFO as results and state so a
        // rapid result → start → state sequence cannot be observed out of order.
        state.persistQueue = state.persistQueue.then(() => {
          state.completedToolStateCallIds.delete(toolCallId);
        });
      }
    }

    // ─── tool_result: reducer writes the tool content + finalizes spawns ───
    // For a main tool (incl. a subagent's parent Task tool, which is
    // main-scoped) the reducer emits `resolveToolResult` → DB content write
    // via the global `toolMsgIdByCallId` map, AND delegates so a parent-spawn
    // tool_result finalizes its run (terminal assistant + thread Active). An
    // inner subagent tool_result resolves into its thread. Not forwarded —
    // the following tool_end triggers fetchAndReplaceMessages.
    if (event.type === 'tool_result') {
      state.sawStreamedEvent = true; // sync: partial output exists even before the queue drains
      state.persistQueue = state.persistQueue.then(() => reduceAndApplyMain(event));
      return;
    }

    // ─── step_complete with turn_metadata: per-step usage + model/provider ───
    // The reducer writes usage/model/provider onto the current step's
    // assistant (main) or the subagent's in-thread assistant (delegated).
    // `result_usage` (grand total) is ignored by the reducer. The operation
    // usage tray derives its total from these per-message usages directly
    // (OpStatusTray → calculateOperationUsageMetrics), so there is no separate
    // accumulation here. Not forwarded (bookkeeping).
    if (event.type === 'step_complete' && event.data?.phase === 'user_message') {
      state.persistQueue = state.persistQueue.then(
        async () => void (await state.localSteer?.confirm(event.data)),
      );
      return;
    }
    if (event.type === 'step_complete' && event.data?.phase === 'turn_metadata') {
      state.persistQueue = state.persistQueue.then(() => reduceAndApplyMain(event));
      return;
    }
    // Claude Code's permission mode, Codex's collaboration mode.
    if (event.type === 'step_complete' && applyLocalModeReport(get, context.topicId, event.data))
      return;

    // ─── stream_start with newStep: new LLM turn ───
    // The reducer flushes the prior turn's content/reasoning/model and opens
    // a new assistant chained off the last tool message (the shared chain rule
    // incl. the `lastToolMsgIdEver` toolless-step rescue — the chain-break fix). We
    // then forward the event (carrying the new assistant id) for live UI.
    if (event.type === 'stream_start' && event.data?.newStep) {
      // Defer same-batch stream_chunk / tool events through persistQueue so the
      // handler receives stream_start FIRST — otherwise it dispatches tools to
      // the OLD assistant (orphan tool bug).
      state.pendingStepTransition = true;
      state.persistQueue = state.persistQueue.then(() => reduceAndApplyMain(event));
      state.persistQueue = state.persistQueue.then(() => {
        event.data.assistantMessage = { id: state.mainState.currentAssistantId };
        eventHandler(event);
        // Step transition complete — handler has the new assistant ID now
        state.pendingStepTransition = false;
      });
      return;
    }

    // ─── Defer terminal events so content writes complete first ───
    // Gateway handler's agent_runtime_end/error triggers fetchAndReplaceMessages,
    // which would read stale DB state (before we persist final content + usage).
    if (event.type === 'agent_runtime_end' || event.type === 'error') {
      state.deferredTerminalEvent = event;
      helpers.notifyTerminalEvent();
      return;
    }

    // tool_state / background_task are interpreted locally after the preceding
    // tools_calling intent has registered its tool row. Do not also forward them
    // to the gateway handler: that path would bootstrap-refetch while the local
    // write-behind create may still be queued.
    if (event.type === 'background_task' || event.data?.chunkType === 'tool_state') {
      state.sawStreamedEvent = true;
      state.persistQueue = state.persistQueue.then(() => reduceAndApplyMain(event));
      return;
    }

    // ─── visible_output_end: make the final text durable BEFORE unlocking ───
    // The handler marks the op `visibleLoadingDone` on this event, which lets
    // the user send a follow-up while the run is still open (CC SDK mode
    // keeps the transport alive, so the terminal flush may be minutes away).
    // That send replaces the store with the server's rows; forwarding only
    // after the reducer's persist has been flushed guarantees those rows
    // already carry the final answer.
    //
    // Skipped when the terminal event already arrived in the same batch: its
    // flush runs right behind this one, and only it can decide whether the
    // text is an echoed error that must NOT be persisted (AuthRequired).
    //
    // `flush` resolves even when a write failed (failures are only stashed),
    // so retry once right here instead of leaving it for the terminal replay
    // minutes away. Unlock either way, matching the terminal path: a
    // persistent DB failure must not keep the input locked.
    if (event.type === 'visible_output_end') {
      state.persistQueue = state.persistQueue.then(async () => {
        if (!state.deferredTerminalEvent) {
          await reduceAndApplyMain(event);
          await messageWriteBatcher.flush('visible-output-end');
          await helpers.replayPendingMainWrites();
        }
        eventHandler(event);
      });
      return;
    }

    // ─── stream_chunk / stream_start(init): drive the reducer for DB ───
    // text/reasoning accumulation, main tool-batch persistence, subagent
    // delegation (thread create / turn boundary / tool persist / live thread
    // bucket), and the init model/provider backfill all live in the reducer.
    // Ordering is preserved by the single FIFO persistQueue. Live MAIN-scope
    // UI is still driven by the raw-event forward below (subagent events are
    // dropped from that forward).
    if (event.type === 'stream_chunk' || event.type === 'stream_start') {
      // A stream_chunk = partial output (text / reasoning / tools / subagent
      // activity). Flag it synchronously so a resume-error retry can't fire
      // before the queued reduce records it. (stream_start init carries only
      // model/provider — no output — so it doesn't count.)
      if (event.type === 'stream_chunk') state.sawStreamedEvent = true;
      state.persistQueue = state.persistQueue.then(() => reduceAndApplyMain(event));
    }

    // ALL subagent-tagged events are handled inline (tool_result) or routed
    // through the per-spawn thread-scoped dispatcher (stream_chunk via
    // persistSubagent*Chunk). They must NOT reach the main gateway handler, which
    // is main-agent-only.
    if ((event.data as any)?.subagent) {
      return;
    }

    // Forward to the unified Gateway handler.
    //
    // Events that used to drive `fetchAndReplaceMessages` on the handler side
    // (`tool_end`, `step_complete:execution_complete`) now wait only for the
    // reducer to settle local raw-message SoT, then tell the handler to skip
    // the DB fetch. This keeps parallel tool batches from being overwritten by
    // a stale DB snapshot while write-behind batchMutate drains independently.
    // `stream_chunk` with server-attached `toolMessageIds` still fetches: that
    // path means the server created rows the client does not have locally.
    //
    // Other forwards (text / reasoning / tools_calling dispatches) stay
    // synchronous so live streaming UX isn't gated on DB round-trips.
    helpers.attachInitialAssistantSeed(event);
    const hasFrontendSotReconciliation =
      event.type === 'tool_end' ||
      (event.type === 'step_complete' &&
        (event.data as { phase?: string } | undefined)?.phase === 'execution_complete');
    const triggersFetchAndReplace =
      hasFrontendSotReconciliation ||
      (event.type === 'stream_chunk' &&
        (event.data as { toolMessageIds?: unknown } | undefined)?.toolMessageIds !== undefined);

    if (state.pendingStepTransition || triggersFetchAndReplace) {
      state.persistQueue = state.persistQueue.then(async () => {
        if (hasFrontendSotReconciliation) {
          markSkipMessageFetch(event);
        } else if (triggersFetchAndReplace) {
          await messageWriteBatcher.flush('before-fetch-replace');
        }
        eventHandler(event);
      });
    } else {
      eventHandler(event);
    }
  };

  const onComplete = () => {
    void helpers.runCompletionCallback(async () => {
      if (state.completed) return;
      state.completed = true;

      if (!isAborted() && !state.deferredTerminalEvent) {
        await helpers.waitForTerminalEvent(HETERO_TERMINAL_EVENT_GRACE_TIMEOUT_MS);
      }

      const isErrorTerminal = state.deferredTerminalEvent?.type === 'error';
      // A run can also end WITHOUT failing and without completing: a stop
      // terminates as `agent_runtime_end { reason: 'interrupted' }` (see
      // the CC adapter). Everything gated on "not an error" must gate on
      // this instead, or a stopped run would drain the queue and fire a
      // "run finished" notification.
      const isCleanCompletion =
        !isErrorTerminal &&
        isCompletedRuntimeEnd(
          (state.deferredTerminalEvent?.data as { reason?: string } | undefined)?.reason,
        );

      // Reset the sidebar "running" status BEFORE awaiting the persist queue.
      // Topic status is independent of message persistence, so a stalled queue
      // (e.g. a subagent-heavy run whose final DB write never settles) must not
      // strand the topic spinning after the CLI has exited — the stuck-spinner
      // this guards against. Content persistence + the terminal forward still
      // wait for queued reducer state so terminal never flushes stale content.
      if (isErrorTerminal) {
        helpers.writeTopicStatus('failed');
      } else if (!isAborted() && isCleanCompletion) {
        // Clean completion: the viewer sees 'active'; a background topic gets
        // the unread badge (markTopicUnread self-guards on activeTopicId).
        if (get().activeTopicId === context.topicId) helpers.writeTopicStatus('active');
        else
          get().markTopicUnread?.({
            agentId: context.agentId,
            groupId: context.groupId,
            topicId: context.topicId,
          });
      } else {
        // Cancel / deferred-tool park — back to a neutral 'active'.
        helpers.writeTopicStatus('active');
      }

      const terminalEvent: AgentStreamEvent = state.deferredTerminalEvent ?? {
        data: {},
        operationId,
        stepIndex: 0,
        timestamp: Date.now(),
        type: 'agent_runtime_end',
      };
      let finalContent = '';

      // Reduce the terminal event through the shared coordinator: it flushes
      // the last step's content/reasoning/model (with echo suppression), and
      // — for an error terminal — emits `setError` → `persistTerminalError`
      // (full error UI). It also drains any subagent run that never saw its
      // parent tool_result (CLI crashed mid-subagent, or the spawn's
      // tool_result arrived after the stream closed), flushing each run's
      // trailing content and marking the thread Active. Queue this terminal
      // reduce behind every prior stream event: content chunks are live-UI
      // only until the reducer accumulates them, so a timeout-based drain
      // would let terminal flush read a stale `mainState`.
      state.persistQueue = state.persistQueue.then(async () => {
        // Snapshot the final content BEFORE terminal reduce resets the
        // accumulator — used for the completion notification body below.
        finalContent = state.mainState.accContent;
        await reduceAndApplyMain(terminalEvent);
        await messageWriteBatcher.flush('terminal');
      });
      const queueDrained = await waitForPersistQueue(state.persistQueue, 'terminal');

      if (queueDrained) {
        // Rows and main patches first; the tool patches below also need
        // their rows to exist.
        await helpers.replayPendingMainWrites();

        for (const [messageId, update] of state.pendingToolFlush) {
          try {
            const result = await messageService.updateToolMessage(messageId, update, {
              agentId: context.agentId,
              topicId: context.topicId,
            });
            if (result?.success === false) {
              throw new Error(`updateToolMessage returned success=false for ${messageId}`);
            }
            state.pendingToolFlush.delete(messageId);
          } catch (err) {
            console.error('[HeterogeneousAgent] Failed to replay tool flush:', err);
          }
        }

        // Replay any subagent flush that failed transiently mid-stream, pinned
        // to its original in-thread assistant (NOT the terminal row).
        for (const [threadId, pending] of state.pendingSubagentFlush) {
          const update: Record<string, any> = {};
          if (pending.content) update.content = pending.content;
          if (pending.reasoning) update.reasoning = { content: pending.reasoning };
          if (Object.keys(update).length === 0) continue;
          try {
            await messageService.updateMessage(pending.messageId, update, {
              agentId: context.agentId,
              topicId: context.topicId,
            });
            state.subagentThreads.get(threadId)?.stream.update(pending.messageId, update);
          } catch (err) {
            console.error('[HeterogeneousAgent] Failed to replay subagent flush:', err);
          }
        }
        state.pendingSubagentFlush.clear();
      }

      if (!isErrorTerminal) {
        // Topic status was already reset ahead of the queue (top of
        // onComplete); forward the deferred terminal with the current
        // frontend SoT so the handler can complete the operation without a
        // DB refresh that may race write-behind batchMutate.
        helpers.attachTerminalFrontendSnapshot(terminalEvent);
        eventHandler(terminalEvent);
        if (!queueDrained) get().completeOperation(operationId);
      }

      // Signal completion to the user — dock badge + (window-hidden) notification,
      // delegated to the shared `afterRunComplete` hook. It does the same
      // showNotification + setBadgeCount fan-out for non-client runtimes. We pass
      // the in-memory accumulated content (the store snapshot isn't durable yet);
      // the shared helper strips markdown + caps length + resolves the title.
      // Skip for aborted runs and for error terminations — including a run
      // the CLI itself reported as stopped (`interrupted`), which is not a
      // finished run and must not announce itself as one.
      if (!isAborted() && isCleanCompletion) {
        await runLifecycle.afterRunComplete({
          context,
          notification: { content: finalContent },
          operationId,
          runId: operationId,
          runScope,
          runtimeType: 'hetero',
          status: 'completed',
        });

        // Shell Work scan for this LOCAL run (no server operation exists to
        // run it); see `createShellWorkScan`. Only clean completions scan.
        await shellWorkScan.complete(state.mainState.currentAssistantId, [
          ...new Set(state.toolMsgIdByCallId.values()),
        ]);
      }
    });
  };

  const onError = (error: HeterogeneousAgentSessionError | string) => {
    void helpers.runCompletionCallback(async () => {
      if (state.completed) return;
      if (retryWithoutResume(error)) return;
      state.completed = true;

      // Reset status ahead of the queue (see onComplete) so a stalled queue
      // can't strand the spinner; persistTerminalError below re-asserts 'failed'
      // with the full error UI.
      helpers.writeTopicStatus(isAborted() ? 'active' : 'failed');

      const deferredMessageError =
        state.deferredTerminalEvent?.type === 'error'
          ? toHeterogeneousAgentMessageError(state.deferredTerminalEvent.data, adapterType)
          : undefined;
      const messageError =
        deferredMessageError || toHeterogeneousAgentMessageError(error, adapterType);
      let shouldClearTerminalErrorContent = false;

      state.persistQueue = state.persistQueue.then(async () => {
        shouldClearTerminalErrorContent = shouldSuppressTerminalErrorEcho(
          state.mainState.accContent,
          messageError,
        );

        if (state.mainState.accContent && !shouldClearTerminalErrorContent) {
          messageWriteBatcher.enqueueUpdateMessage(
            state.mainState.currentAssistantId,
            { content: state.mainState.accContent },
            messageWriteCtx,
            console.error,
          );
        }
        await messageWriteBatcher.flush('error');
      });
      await waitForPersistQueue(state.persistQueue, 'error');

      // If the error came from a user-initiated cancel (SIGINT → non-zero
      // exit), don't surface it as a runtime error toast — the operation is
      // already marked cancelled and the partial content is persisted above.
      if (isAborted()) {
        helpers.writeTopicStatus('active');
        return;
      }

      await helpers.persistTerminalError(messageError, {
        clearContent: shouldClearTerminalErrorContent,
      });
    });
  };

  return { onComplete, onError, onStreamEvent };
};
