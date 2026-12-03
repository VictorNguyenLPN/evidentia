import type { AgentStreamEvent } from '@lobechat/agent-gateway-client';
import { stripGoalCommand } from '@lobechat/builtin-tool-goal';
import {
  appendAttachedFilesToPrompt,
  createMainAgentRunState,
} from '@lobechat/heterogeneous-agents';
import { normalizeHeterogeneousProviderConfig } from '@lobechat/types';
import { toast } from '@lobehub/ui';
import { t } from 'i18next';

import { getActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { heterogeneousAgentService } from '@/services/electron/heterogeneousAgent';
import {
  type MessageBatchOperation,
  type MessageQueryContext,
  messageService,
} from '@/services/message';
import { workService } from '@/services/work';
import { resolveRunPermissionMode } from '@/store/chat/heteroPermissionMode';
import { resolveRunCollaborationMode } from '@/store/chat/heteroPlanMode';
import { topicSelectors } from '@/store/chat/selectors';
import { type ChatStore, useChatStore } from '@/store/chat/store';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { getUserStoreState } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

import { buildRunLifecycle } from '../../../lifecycle/buildRunLifecycle';
import { drainQueuedTurn, sendQueuedTurn } from '../../../lifecycle/queuedFollowUp';
import type { RunScope } from '../../../lifecycle/types';
import { createGatewayEventHandler } from '../../gateway/gatewayEventHandler';
import { isCompletedRuntimeEnd } from '../../gateway/runtimeEndReason';
import { markUnfinishedToolsCancelled } from '../cancelledTools';
import {
  shouldSuppressTerminalErrorEcho,
  toHeterogeneousAgentMessageError,
} from '../heteroMessageError';
import { getNativeHeteroSessionBindingKey, isRecoverableResumeError } from '../heteroResume';
import { claimLocalRunFee, settleLocalRunFee } from '../localRunFee';
import { createMessageWriteBatcher } from '../messageWriteBatcher';
import { createPendingCreateLedger } from '../pendingCreateLedger';
import { waitForPersistQueue } from '../persistQueue';
import { createShellWorkScan } from '../shellWorkScan';
import { createToolStateSnapshotClaimer } from '../toolStateSnapshot';
import { createMainIntentApplier } from './mainIntents';
import {
  prepareSendPromptInputs,
  startHeteroSession,
  validateProviderBinding,
} from './sessionSetup';
import { createHeteroStreamHandlers } from './streamHandlers';
import { createSubagentIntentApplier, rehydrateClientSubagentRuns } from './subagentIntents';
import type {
  HeterogeneousAgentExecutionOutcome,
  HeterogeneousAgentExecutorParams,
  HeteroRunContext,
  HeteroRunState,
} from './types';
import { createHeteroRunHelpers, getTopicMetadataById, subscribeBroadcasts } from './utils';

export type { HeterogeneousAgentExecutionOutcome, HeterogeneousAgentExecutorParams } from './types';

/**
 * Execute a prompt via an external agent CLI.
 *
 * Flow:
 * 1. Subscribe to IPC broadcasts (`heteroAgentEvent` carrying `AgentStreamEvent`)
 * 2. Spawn agent process via heterogeneousAgentService
 * 3. Main runs JSONL framing + adapter + toStreamEvent (`AgentStreamPipeline`)
 *    so events arrive renderer-side already in the unified wire shape.
 * 4. Feed AgentStreamEvents into createGatewayEventHandler (unified handler)
 * 5. Tool messages created via messageService before emitting tool events
 */
export const executeHeterogeneousAgent = async (
  get: () => ChatStore,
  params: HeterogeneousAgentExecutorParams,
): Promise<HeterogeneousAgentExecutionOutcome | void> => {
  const {
    assistantMessageId,
    attachedFiles,
    context,
    heterogeneousProvider: persistedHeterogeneousProvider,
    imageList,
    message,
    operationId,
    replayTranscript,
    replayTranscriptConfigDir,
    replayTranscriptStartedAt,
    resumeBindingKey,
    resumeSessionId,
    workingDirectory,
    workingDirectoryConfig,
  } = params;
  // Navigation can move to another workspace during the awaits below.
  const workspaceId = 'workspaceId' in params ? params.workspaceId : getActiveWorkspaceId();

  const heterogeneousProvider = normalizeHeterogeneousProviderConfig(
    persistedHeterogeneousProvider,
  );
  const adapterType = heterogeneousProvider.type;
  const serverDefaultConfiguredModel =
    heterogeneousProvider.authMode === 'api' &&
    heterogeneousProvider.apiConfig?.source === 'server-default'
      ? heterogeneousProvider.apiConfig.model.trim() || undefined
      : undefined;

  const runScope: RunScope = context.scope === 'sub_agent' ? 'sub_agent' : 'top_level';
  const abortSignal = get().operations?.[operationId]?.abortController?.signal;
  const isAborted = () => !!abortSignal?.aborted;
  const messageWriteCtx: MessageQueryContext = {
    agentId: context.agentId,
    topicId: context.topicId,
  };
  const pendingCreateLedger = createPendingCreateLedger({
    createMessage: messageService.createMessage,
    flush: (reason) => messageWriteBatcher.flush(reason),
  });
  const messageWriteBatcher = createMessageWriteBatcher({
    batchMutate: (
      messageService as { batchMutate?: (operations: MessageBatchOperation[]) => Promise<any> }
    ).batchMutate,
    beforeBatch: () => pendingCreateLedger.retryNew(),
    createMessage: messageService.createMessage,
    onCreated: get().internal_confirmClientMessages,
    updateMessage: messageService.updateMessage,
    updateToolMessage: messageService.updateToolMessage,
  });

  const ctx: HeteroRunContext = {
    abortSignal,
    adapterType,
    assistantMessageId,
    claimToolStateSnapshot: createToolStateSnapshotClaimer(get, operationId),
    context,
    eventHandler: createGatewayEventHandler(get, {
      assistantMessageId,
      context,
      operationId,
      runtimeType: 'hetero',
    }),
    get,
    heterogeneousProvider,
    isAborted,
    messageWriteBatcher,
    messageWriteCtx,
    operationId,
    pendingCreateLedger,
    runLifecycle: buildRunLifecycle(get, {
      context,
      parentMessageId: assistantMessageId,
      parentMessageType: 'assistant',
      runId: operationId,
      runScope,
      runtimeType: 'hetero',
    }),
    runScope,
    serverDefaultConfiguredModel,
    shellWorkScan: createShellWorkScan({
      persist: pendingCreateLedger.ensureParentPersisted,
      refresh: workService.refreshConversation,
      register: workService.registerShellWorksForRun,
      topicId: context.topicId,
    }),
    updateTopicMetadata: get().updateTopicMetadata,
    workingDirectory,
    workingDirectoryConfig,
    workspaceId,
  };

  const state: HeteroRunState = {
    activeSessionBindingKey: getNativeHeteroSessionBindingKey(adapterType),
    completed: false,
    completedToolStateCallIds: new Set(),
    completionCallbackPromise: null,
    deferredTerminalEvent: null,
    fallbackPromise: undefined,
    heteroSessionId: undefined,
    ipcRunSessionId: undefined,
    localSteer: undefined,
    mainState: createMainAgentRunState(assistantMessageId),
    mainToolCallIds: new Set(),
    outcome: undefined,
    pendingMainFlush: new Map(),
    pendingResumeSessionId: undefined,
    pendingStepTransition: false,
    pendingSubagentFlush: new Map(),
    pendingToolFlush: new Map(),
    persistedResumeSessionId: undefined,
    persistQueue: Promise.resolve(),
    resumeFallbackTriggered: false,
    resumeSessionPersistQueue: Promise.resolve(),
    runExternalAccountId: undefined,
    runFee: params.runFee ?? {},
    runIdentitySettled: Promise.resolve(),
    sawStreamedEvent: false,
    subagentThreads: new Map(),
    terminalErrorPersisted: false,
    terminalEventWaiters: [],
    terminalToolMessageIds: new Set(),
    toolMsgIdByCallId: new Map(),
    toolThreadIdByCallId: new Map(),
    unregisterTaskStopper: undefined,
    unsubscribe: undefined,
  };

  const helpers = createHeteroRunHelpers(ctx, state, { replayTranscript });
  const applySubagentIntent = createSubagentIntentApplier(ctx, state, helpers);
  const { reduceAndApplyMain } = createMainIntentApplier({
    applySubagentIntent,
    ctx,
    helpers,
    state,
  });

  const retryWithoutResume = (error: unknown): boolean => {
    if (
      state.resumeFallbackTriggered ||
      !resumeSessionId ||
      !isRecoverableResumeError(error) ||
      helpers.hasStreamedState()
    ) {
      return false;
    }

    state.resumeFallbackTriggered = true;
    state.completed = true;
    state.fallbackPromise = (async () => {
      await helpers.clearStaleResumeMetadata().catch(console.error);
      toast?.info?.(
        t(
          adapterType === 'cursor'
            ? 'heteroAgent.resumeReset.cursorAcpIncompatible'
            : 'heteroAgent.resumeReset.resumeFailed',
          { ns: 'chat' },
        ),
      );
      await executeHeterogeneousAgent(get, {
        ...params,
        resumeSessionId: undefined,
        runFee: state.runFee,
        workspaceId,
      });
    })();

    return true;
  };

  await rehydrateClientSubagentRuns(ctx, state);

  const binding = await validateProviderBinding(ctx, helpers);
  if (binding.invalid) return;

  // A run this desktop spawns never reaches `execAgent`: it reports its fee here,
  // and a refused fee, or a Stop while the hold was pending, ends it before the CLI starts.
  const feeStop = params.runFee
    ? undefined
    : await claimLocalRunFee(state.runFee, { ...params, workspaceId }, abortSignal);
  if (feeStop === 'stopped') return void helpers.writeTopicStatus('active');
  if (feeStop) return void (await helpers.persistTerminalError(feeStop));

  try {
    const sidForCancel = await startHeteroSession({
      binding,
      ctx,
      helpers,
      resumeBindingKey,
      resumeSessionId,
      state,
    });

    const streamHandlers = createHeteroStreamHandlers({
      ctx,
      helpers,
      reduceAndApplyMain,
      retryWithoutResume,
      state,
    });
    state.unsubscribe = subscribeBroadcasts(sidForCancel, streamHandlers);

    const { resumeReplayMessages, systemContext } = await prepareSendPromptInputs({
      ctx,
      ipcRunSessionId: sidForCancel,
      params,
      sidForCancel,
      state,
    });

    const runTopicMetadata = getTopicMetadataById(get(), context.topicId ?? undefined);
    // Send the prompt — blocks until process exits
    const sendResult = await heterogeneousAgentService.sendPrompt({
      agentId: context.agentId,
      assistantMessageId,
      // The Codex Plan switch.
      collaborationMode: resolveRunCollaborationMode(adapterType, runTopicMetadata),
      imageList,
      operationId,
      permissionMode: resolveRunPermissionMode(adapterType, runTopicMetadata),
      // `/goal` travels as system-context instructions; the CLI gets only the
      // request so its own `/goal` command does not take the message over.
      prompt: appendAttachedFilesToPrompt(stripGoalCommand(message), attachedFiles),
      ...(replayTranscript
        ? { replayTranscript: true, replayTranscriptConfigDir, replayTranscriptStartedAt }
        : {}),
      ...(resumeReplayMessages?.length ? { resumeReplayMessages } : {}),
      sessionId: sidForCancel,
      systemContext: systemContext || undefined,
      topicId: context.topicId ?? undefined,
      userId: userProfileSelectors.userId(getUserStoreState()),
      workspaceId: workspaceId ?? undefined,
    });
    const replayOutcome = (sendResult as HeterogeneousAgentExecutionOutcome | undefined)?.replay;
    if (replayOutcome) state.outcome = { replay: replayOutcome };
    await helpers.waitForCompletionCallback();

    const sessionInfo = await heterogeneousAgentService
      .getSessionInfo(sidForCancel)
      .catch(() => undefined);
    if (sessionInfo?.agentSessionId && context.topicId) {
      await helpers.persistResumeSessionId(sessionInfo.agentSessionId, 'success-path');
    }

    const terminalEvent = state.deferredTerminalEvent as AgentStreamEvent | null;
    const drainableTerminal =
      terminalEvent?.type !== 'error' &&
      isCompletedRuntimeEnd((terminalEvent?.data as { reason?: string } | undefined)?.reason);
    state.localSteer?.settle();
    if (!isAborted() && drainableTerminal) {
      const contextKey = messageMapKey(context);
      const turn = drainQueuedTurn(get, contextKey); // Queue mode: the head alone
      if (turn.messages.length > 0) {
        // Complete this op + mark unread BEFORE the next sendMessage: its queue check would
        // still see this op as running and re-queue the content into an orphaned operation.
        get().completeOperation(operationId);
        const completedOp = get().operations?.[operationId];
        if (completedOp?.context.agentId) {
          get().markTopicUnread?.({
            agentId: completedOp.context.agentId,
            groupId: completedOp.context.groupId,
            topicId: completedOp.context.topicId,
          });
        }

        setTimeout(() => {
          sendQueuedTurn(useChatStore.getState, { ...context }, turn).catch((e: unknown) => {
            console.error('[heterogeneousAgentExecutor] sendMessage for queued content failed:', e);
          });
        }, 100);
      }
    }
  } catch (error) {
    if (!state.completed) {
      if (retryWithoutResume(error)) {
        await state.fallbackPromise;
        return;
      }
      state.completed = true;
      // `sendPrompt` rejects when the CLI exits non-zero, which is how SIGINT
      // lands here too. If the user cancelled, don't surface an error.
      if (isAborted()) {
        helpers.writeTopicStatus('active');
        return;
      }
      const messageError = toHeterogeneousAgentMessageError(error, adapterType);
      await helpers.persistTerminalError(messageError, {
        clearContent: shouldSuppressTerminalErrorEcho(state.mainState.accContent, messageError),
      });
    }
  } finally {
    await helpers.waitForCompletionCallback();
    if (isAborted() && !state.resumeFallbackTriggered) {
      state.persistQueue = state.persistQueue.then(() => messageWriteBatcher.flush('cancel'));
      await waitForPersistQueue(state.persistQueue, 'cancel')
        .then(() =>
          markUnfinishedToolsCancelled(get(), operationId, {
            completedCallIds: state.completedToolStateCallIds,
            mainCallIds: state.mainToolCallIds,
            messageIdByCallId: state.toolMsgIdByCallId,
          }),
        )
        .catch((err) => console.error('[HeterogeneousAgent] cancelled tool cleanup failed:', err));
    }
    state.unsubscribe?.();
    state.unregisterTaskStopper?.();
    state.localSteer?.settle();
    if (state.ipcRunSessionId) {
      try {
        await heterogeneousAgentService.stopSession(state.ipcRunSessionId);
      } catch (err) {
        // Cleanup is best-effort and must not replace the run's real outcome.
        console.error('[HeterogeneousAgent] IPC run session cleanup failed:', err);
      }
    }

    if (!state.resumeFallbackTriggered && context.topicId) {
      try {
        const stuckRunning =
          topicSelectors.getTopicById(context.topicId)(get())?.status === 'running';
        if (stuckRunning) {
          const terminal = state.deferredTerminalEvent as AgentStreamEvent | null;
          helpers.writeTopicStatus(terminal?.type === 'error' ? 'failed' : 'active');
          get().completeOperation(operationId);
        }
      } catch (err) {
        console.error('[HeterogeneousAgent] status reconcile backstop failed:', err);
      }
    }
    // The resume-fallback retry inherited the claim and settles it.
    if (!state.resumeFallbackTriggered) {
      const terminal = state.deferredTerminalEvent as AgentStreamEvent | null;
      await settleLocalRunFee(state.runFee, {
        aborted: isAborted(),
        failed: state.terminalErrorPersisted,
        terminal,
      });
    }
  }

  if (state.fallbackPromise) {
    await state.fallbackPromise;
  }

  if (state.terminalErrorPersisted) return { ...state.outcome, terminalError: true };

  return state.outcome;
};
