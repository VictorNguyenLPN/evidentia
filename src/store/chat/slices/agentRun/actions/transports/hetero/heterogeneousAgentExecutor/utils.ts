import type { AgentStreamEvent } from '@lobechat/agent-gateway-client';
import type { HeterogeneousAgentSessionError } from '@lobechat/electron-client-ipc';
import type {
  ChatMessageError,
  ChatTopicMetadata,
  ChatTopicStatus,
  ModelUsage,
  UIChatMessage,
  WorkingDirConfig,
} from '@lobechat/types';
import { createNanoId } from '@lobechat/utils';

import { agentQuotaService } from '@/services/agentQuota';
import { type MessageBatchOperation, messageService } from '@/services/message';
import { type StreamRetryMetadata } from '@/store/chat/slices/operation/types';
import { type ChatStore } from '@/store/chat/store';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { getElectronStoreState } from '@/store/electron';
import {
  removeHeteroSessionBindingKeyForWorkingDirectory,
  removeHeteroSessionIdForWorkingDirectory,
  setHeteroSessionBindingKeyForWorkingDirectory,
  setHeteroSessionIdForWorkingDirectory,
} from '@/utils/heteroSessionByWorkingDirectory';

import type { HeteroRunContext, HeteroRunState, MessageBatchMutationResult } from './types';

/** Mirrors `idGenerator('threads', 16)` on the server so sync-allocated ids have the same shape. */
export const generateThreadId = () => `thd_${createNanoId(16)()}`;

export const markSkipMessageFetch = (event: AgentStreamEvent): void => {
  event.data = { ...event.data, skipMessageFetch: true };
};

export const getTopicMetadataById = (
  store: ChatStore,
  topicId: string | undefined,
): ChatTopicMetadata | undefined => {
  if (!topicId) return;

  for (const topicData of Object.values(store.topicDataMap ?? {})) {
    const topic = topicData?.items?.find((item) => item.id === topicId);
    if (topic) return topic.metadata;
  }
};

export const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

export const pickString = (...values: unknown[]): string | undefined =>
  values.find((value): value is string => typeof value === 'string' && value.length > 0);

export const pickFiniteNumber = (...values: unknown[]): number | undefined =>
  values.find((value): value is number => typeof value === 'number' && Number.isFinite(value));

export const toStreamRetryMetadata = (
  event: AgentStreamEvent,
  fallbackAgentType: string,
): StreamRetryMetadata => {
  const data = asRecord(event.data);

  return {
    agentType: pickString(data.agentType, fallbackAgentType),
    attempt: pickFiniteNumber(data.attempt),
    delayMs: pickFiniteNumber(data.delayMs),
    error: pickString(data.error, data.errorType, data.kind, data.message),
    errorStatus: pickFiniteNumber(data.errorStatus, data.status, data.statusCode, data.httpStatus),
    maxAttempts: pickFiniteNumber(data.maxAttempts),
    provider: pickString(data.provider),
  };
};

/**
 * Subscribe to Electron IPC broadcasts. As of phase 0, the main
 * process runs JSONL framing + adapter conversion + `toStreamEvent` itself
 * (`AgentStreamPipeline` from `@lobechat/heterogeneous-agents/spawn`), so the
 * renderer receives ready-made `AgentStreamEvent`s with no per-event adapter
 * step. Returns unsubscribe function.
 */
export const subscribeBroadcasts = (
  sessionId: string,
  callbacks: {
    onComplete: () => void;
    onError: (error: HeterogeneousAgentSessionError | string) => void;
    onStreamEvent: (event: AgentStreamEvent) => void;
  },
): (() => void) => {
  if (!window.electron?.ipcRenderer) return () => {};

  const ipc = window.electron.ipcRenderer;

  const onStreamEvent = (_e: any, data: { event: AgentStreamEvent; sessionId: string }) => {
    if (data.sessionId === sessionId) callbacks.onStreamEvent(data.event);
  };
  const onComplete = (_e: any, data: { sessionId: string }) => {
    if (data.sessionId === sessionId) callbacks.onComplete();
  };
  const onError = (
    _e: any,
    data: { error: HeterogeneousAgentSessionError | string; sessionId: string },
  ) => {
    if (data.sessionId === sessionId) callbacks.onError(data.error);
  };

  const unsubscribeStreamEvent = ipc.on('heteroAgentEvent' as any, onStreamEvent);
  const unsubscribeComplete = ipc.on('heteroAgentSessionComplete' as any, onComplete);
  const unsubscribeError = ipc.on('heteroAgentSessionError' as any, onError);

  return () => {
    unsubscribeStreamEvent();
    unsubscribeComplete();
    unsubscribeError();
  };
};

export const HETERO_TERMINAL_EVENT_GRACE_TIMEOUT_MS = 3_000;

export class MessageBatchMutationError extends Error {
  constructor(public readonly result: MessageBatchMutationResult) {
    const failed = result.results?.filter((item) => !item.success) ?? [];
    const reasons = [...new Set(failed.map((item) => item.error).filter(Boolean))];
    super(
      `messageService.batchMutate failed for ${failed.length || 'unknown'} operation(s)` +
        (reasons.length > 0 ? `: ${reasons.join('; ')}` : ''),
    );
  }
}

export const mutateMessageBatch = async (operations: MessageBatchOperation[]): Promise<void> => {
  const batchMutate = (
    messageService as { batchMutate?: (operations: MessageBatchOperation[]) => Promise<any> }
  ).batchMutate;

  if (!batchMutate) {
    for (const operation of operations) {
      if (operation.type === 'createMessage') await messageService.createMessage(operation.message);
      else if (operation.type === 'updateToolMessage')
        await messageService.updateToolMessage(operation.id, operation.value);
      else await messageService.updateMessage(operation.id, operation.value);
    }
    return;
  }

  const result = (await batchMutate(operations)) as MessageBatchMutationResult;
  const failed = (result?.results ?? []).filter(
    (item: { success?: boolean }) => item.success === false,
  );
  if (result?.success === false || failed.length > 0) {
    throw new MessageBatchMutationError(result);
  }
};

export const createHeteroRunHelpers = (
  ctx: HeteroRunContext,
  state: HeteroRunState,
  options: { replayTranscript?: boolean },
) => {
  const {
    adapterType,
    context,
    get,
    heterogeneousProvider,
    isAborted,
    messageWriteBatcher,
    messageWriteCtx,
    operationId,
    pendingCreateLedger,
    runLifecycle,
    runScope,
    updateTopicMetadata,
    workingDirectory,
    workingDirectoryConfig,
  } = ctx;

  /** Rows this executor creates; the write batcher persists them later. */
  const createClientRow = (id: string, value: any, dispatchContext: { operationId: string }) =>
    get().internal_dispatchMessage({ id, type: 'createMessage', value }, dispatchContext, {
      creationOrigin: 'client',
    });

  /**
   * Per-message provenance stamped on every row this run persists: the CC
   * session id (`heteroSessionId`) and, when known, the turn's CC `message.id`
   * (`heteroMessageId`). Returns `{}` when neither is known so callers can
   * spread it without minting empty metadata. Mirrors the server handler's
   * `heteroProvenance`.
   */
  const heteroProvenance = (
    heteroMessageId?: string,
  ): { heteroMessageId?: string; heteroSessionId?: string } => {
    const out: { heteroMessageId?: string; heteroSessionId?: string } = {};
    if (state.heteroSessionId) out.heteroSessionId = state.heteroSessionId;
    if (heteroMessageId) out.heteroMessageId = heteroMessageId;
    return out;
  };

  /** Later intents carry a superset of the payload, so a shallow merge wins. */
  const stashMainFlush = (messageId: string, update: Record<string, any>) => {
    state.pendingMainFlush.set(messageId, { ...state.pendingMainFlush.get(messageId), ...update });
  };

  const notifyTerminalEvent = () => {
    const waiters = state.terminalEventWaiters;
    state.terminalEventWaiters = [];
    for (const resolve of waiters) resolve();
  };

  const waitForTerminalEvent = (ms: number): Promise<void> => {
    if (state.deferredTerminalEvent) return Promise.resolve();

    return new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        state.terminalEventWaiters = state.terminalEventWaiters.filter(
          (waiter) => waiter !== finish,
        );
        resolve();
      };
      const timer = setTimeout(finish, ms);
      state.terminalEventWaiters.push(finish);
    });
  };

  const runCompletionCallback = (callback: () => Promise<void>): Promise<void> => {
    if (state.completionCallbackPromise) return state.completionCallbackPromise;

    state.completionCallbackPromise = callback().catch((err) => {
      console.error('[HeterogeneousAgent] completion callback failed:', err);
    });
    return state.completionCallbackPromise;
  };

  const waitForCompletionCallback = async () => {
    const promise = state.completionCallbackPromise;
    if (promise) await promise;
  };

  const getCurrentFrontendMessages = (messageContext = context) =>
    (get().dbMessagesMap?.[messageMapKey(messageContext)] ??
      get().messagesMap?.[messageMapKey(messageContext)] ??
      []) as UIChatMessage[];

  const attachInitialAssistantSeed = (event: AgentStreamEvent): void => {
    if (event.type !== 'stream_start') return;
    if ((event.data as { newStep?: boolean } | undefined)?.newStep) return;
    const data = (event.data ?? {}) as Record<string, any>;
    if (data.assistantMessage?.id) return;

    data.assistantMessage = {
      agentId: context.agentId,
      id: state.mainState.currentAssistantId,
      model: data.model,
      provider: data.provider,
      role: 'assistant',
      topicId: context.topicId ?? undefined,
    };
    event.data = data;
  };

  const attachTerminalFrontendSnapshot = (event: AgentStreamEvent): void => {
    if (event.type !== 'agent_runtime_end') return;
    const data = (event.data ?? {}) as Record<string, any>;
    if (Array.isArray(data.uiMessages)) return;

    const uiMessages = getCurrentFrontendMessages();
    if (uiMessages.length === 0) return;
    event.data = { ...data, uiMessages };
  };

  const getPersistedWorkingDirectoryConfig = (
    topicMetadata: ChatTopicMetadata | undefined,
  ): WorkingDirConfig | undefined =>
    // Prefer the topic's CURRENT config: GitStatus may have persisted richer
    // branch/PR/CI (`git.github`) onto it while the CLI ran, which the run-start
    // captured config would drop. That one is only for a topic with none yet.
    topicMetadata?.workingDirectoryConfig ??
    workingDirectoryConfig ??
    (workingDirectory === undefined ? undefined : { path: workingDirectory });

  const hasStreamedState = () =>
    state.sawStreamedEvent ||
    !!state.mainState.accContent ||
    !!state.mainState.accReasoning ||
    state.mainState.toolState.payloads.length > 0 ||
    state.toolMsgIdByCallId.size > 0 ||
    state.mainState.subagents.runs.size > 0;

  // The CLI session and its cwd live on THIS machine: every cwd write pins it.
  const getRunMachinePin = async () => {
    const deviceId = await getElectronStoreState().resolveGatewayDeviceId();
    return deviceId ? { boundDeviceId: deviceId } : {};
  };

  const clearStaleResumeMetadata = async () => {
    if (!context.topicId || !updateTopicMetadata) return;
    const topicMetadata = getTopicMetadataById(get(), context.topicId);
    await updateTopicMetadata(context.topicId, {
      ...(await getRunMachinePin()),
      heteroSessionBindingKey: undefined,
      heteroSessionBindingKeyByWorkingDirectory: removeHeteroSessionBindingKeyForWorkingDirectory(
        topicMetadata,
        workingDirectory,
      ),
      heteroSessionId: undefined,
      heteroSessionIdByWorkingDirectory: removeHeteroSessionIdForWorkingDirectory(
        topicMetadata,
        workingDirectory,
      ),
      workingDirectory: workingDirectory ?? '',
      workingDirectoryConfig: getPersistedWorkingDirectoryConfig(topicMetadata),
    });
  };

  const persistResumeSessionId = (sessionId: string, source: string): Promise<void> => {
    const topicId = context.topicId ?? undefined;
    if (!topicId || !updateTopicMetadata) return state.resumeSessionPersistQueue;
    if (
      sessionId === state.persistedResumeSessionId ||
      sessionId === state.pendingResumeSessionId
    ) {
      return state.resumeSessionPersistQueue;
    }

    state.pendingResumeSessionId = sessionId;
    state.resumeSessionPersistQueue = state.resumeSessionPersistQueue
      .catch(() => {})
      .then(async () => {
        const topicMetadata = getTopicMetadataById(get(), topicId);
        await updateTopicMetadata(topicId, {
          ...(await getRunMachinePin()),
          heteroSessionBindingKey: state.activeSessionBindingKey,
          heteroSessionBindingKeyByWorkingDirectory: setHeteroSessionBindingKeyForWorkingDirectory(
            topicMetadata,
            workingDirectory,
            state.activeSessionBindingKey,
          ),
          heteroSessionId: sessionId,
          heteroSessionIdByWorkingDirectory: setHeteroSessionIdForWorkingDirectory(
            topicMetadata,
            workingDirectory,
            sessionId,
          ),
          workingDirectory: workingDirectory ?? '',
          workingDirectoryConfig: getPersistedWorkingDirectoryConfig(topicMetadata),
        });
        state.persistedResumeSessionId = sessionId;
      })
      .catch((err) => {
        console.error(`[HeterogeneousAgent] Failed to persist resume session id (${source}):`, err);
      })
      .finally(() => {
        if (state.pendingResumeSessionId === sessionId) state.pendingResumeSessionId = undefined;
      });

    return state.resumeSessionPersistQueue;
  };

  const writeTopicStatus = (status: ChatTopicStatus): void => {
    if (!context.topicId) return;
    void get().updateTopicStatus?.({
      agentId: context.agentId,
      groupId: context.groupId,
      status,
      topicId: context.topicId,
    });
  };

  const persistTerminalError = async (
    messageError: ChatMessageError,
    errOptions?: { clearContent?: boolean },
  ) => {
    const firstTerminalError = !state.terminalErrorPersisted;
    state.terminalErrorPersisted = true;
    writeTopicStatus('failed');
    get().internal_toggleToolCallingStreaming(state.mainState.currentAssistantId, undefined);
    get().completeOperation(operationId);

    if (errOptions?.clearContent) {
      await messageService
        .updateMessage(
          state.mainState.currentAssistantId,
          { content: '' },
          {
            agentId: context.agentId,
            topicId: context.topicId,
          },
        )
        .catch(console.error);
    }

    const updateResult = await messageService
      .updateMessageError(state.mainState.currentAssistantId, messageError, {
        agentId: context.agentId,
        groupId: context.groupId,
        threadId: context.threadId,
        topicId: context.topicId,
      })
      .catch(console.error);

    if (updateResult?.success && updateResult.messages) {
      get().replaceMessages(updateResult.messages, { context });
    } else {
      await get().refreshMessages().catch(console.error);
    }

    get().internal_dispatchMessage(
      {
        id: state.mainState.currentAssistantId,
        type: 'updateMessage',
        value: {
          ...(errOptions?.clearContent ? { content: '' } : {}),
          error: messageError,
        },
      },
      { operationId },
    );

    if (firstTerminalError && !isAborted()) {
      await runLifecycle.afterRunComplete({
        context,
        notification: { error: messageError },
        operationId,
        runId: operationId,
        runScope,
        runtimeType: 'hetero',
        status: 'failed',
      });
    }
  };

  const recordQuotaLedgerUsage = (intent: {
    messageId: string;
    model?: string;
    usage: unknown;
  }) => {
    // A replay re-reads a turn the provider already billed, and the rows it
    // writes carry fresh message ids — so the server's message-id dedupe
    // cannot recognise them and the same spend would be counted twice,
    // skewing account routing. The usage still lands on the message for
    // display; only the ledger write is suppressed.
    if (options.replayTranscript) return;
    if (
      (adapterType !== 'claude-code' && adapterType !== 'codex') ||
      (heterogeneousProvider.authMode ?? 'subscription') !== 'subscription' ||
      // turn_metadata can carry only model/provider — nothing to ledger.
      !intent.usage
    )
      return;
    const submit = () => {
      const u = intent.usage as ModelUsage;
      agentQuotaService
        .recordUsage({
          agentId: context.agentId,
          externalAccountId: state.runExternalAccountId,
          messageId: intent.messageId,
          model: intent.model,
          operationId,
          provider: adapterType,
          topicId: context.topicId ?? undefined,
          usage:
            adapterType === 'codex'
              ? {
                  // Codex has no cache-write tier, and its reasoning output bills
                  // at the output rate as its own ledger tier — split it out of
                  // the plain output count.
                  cacheRead: u.inputCachedTokens,
                  input: u.inputCacheMissTokens,
                  output:
                    u.totalOutputTokens === undefined
                      ? undefined
                      : u.totalOutputTokens - (u.outputReasoningTokens ?? 0),
                  reasoning: u.outputReasoningTokens,
                }
              : {
                  cacheRead: u.inputCachedTokens,
                  cacheWrite5m: u.inputWriteCacheTokens,
                  input: u.inputCacheMissTokens,
                  output: u.totalOutputTokens,
                },
        })
        .catch(() => {});
    };
    state.runIdentitySettled.then(submit, submit);
  };

  const updateMessageOrThrow = async (messageId: string, update: Record<string, any>) => {
    const result = await messageService.updateMessage(messageId, update, {
      agentId: context.agentId,
      topicId: context.topicId,
    });
    if (result?.success === false) {
      throw new Error(`messageService.updateMessage returned success=false for ${messageId}`);
    }
  };

  /**
   * Retry each failed row create, then each stashed main-assistant patch, once.
   * Order is load-bearing: rows first, in the order they were enqueued (that is
   * their FK dependency order), then the content patches — an update against a
   * row that does not exist yet matches zero rows yet still reports success.
   * Best-effort by design: a write that fails again stays stashed for the next
   * replay, and never holds the run or the input lock.
   */
  const replayPendingMainWrites = async () => {
    await pendingCreateLedger.drain();
    for (const [messageId, update] of state.pendingMainFlush) {
      try {
        await updateMessageOrThrow(messageId, update);
        state.pendingMainFlush.delete(messageId);
      } catch (err) {
        console.error('[HeterogeneousAgent] Failed to replay main assistant flush:', err);
      }
    }
  };

  const enqueueMainToolResult = (
    toolCallId: string,
    content: string,
    isError: boolean,
    pluginState?: Record<string, any>,
  ) => {
    if (!state.mainToolCallIds.has(toolCallId)) return;

    state.completedToolStateCallIds.add(toolCallId);
    const toolMsgId = state.toolMsgIdByCallId.get(toolCallId);
    if (!toolMsgId) {
      console.warn('[HeterogeneousAgent] tool_result for unknown toolCallId:', toolCallId);
      return;
    }

    state.terminalToolMessageIds.add(toolMsgId);
    state.pendingToolFlush.delete(toolMsgId);

    const toolUpdate = {
      content,
      pluginError: isError ? { message: content } : undefined,
      pluginState,
    };
    messageWriteBatcher.enqueueToolMessageUpdate(toolMsgId, toolUpdate, messageWriteCtx, (err) => {
      console.error('[HeterogeneousAgent] Failed to update tool message content:', err);
      state.pendingToolFlush.set(toolMsgId, toolUpdate);
    });
  };

  return {
    attachInitialAssistantSeed,
    attachTerminalFrontendSnapshot,
    clearStaleResumeMetadata,
    createClientRow,
    enqueueMainToolResult,
    getCurrentFrontendMessages,
    hasStreamedState,
    heteroProvenance,
    notifyTerminalEvent,
    persistResumeSessionId,
    persistTerminalError,
    recordQuotaLedgerUsage,
    replayPendingMainWrites,
    runCompletionCallback,
    stashMainFlush,
    waitForCompletionCallback,
    waitForTerminalEvent,
    writeTopicStatus,
  };
};

export type HeteroRunHelpers = ReturnType<typeof createHeteroRunHelpers>;
