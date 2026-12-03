import { type AgentRuntimeContext } from '@lobechat/agent-runtime';
import { type ConversationContext } from '@lobechat/types';
import { t } from 'i18next';

import { type AgentInterventionSourceAction } from '@/services/aiAgent';
import { type OptimisticUpdateContext } from '@/store/chat/slices/message/actions/optimisticUpdate';
import { dbMessageSelectors } from '@/store/chat/slices/message/selectors';
import { type ChatStore } from '@/store/chat/store';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';

import { readClientRunInputs } from '../ensureFullHistoryForClientRun';
import {
  shouldUseConfiguredGatewayResume as resolveConfiguredGatewayResume,
  shouldUseGatewayResume as resolveGatewayResume,
} from '../gatewayResume';
import {
  type ChatStoreGetter,
  completeOpsById,
  discardAlreadyResolvedSource,
  emitRunResumed,
  getRequestMetadataFromMessageChain,
  getRunningServerOps,
  interactionTurnParentId,
  resolveEffectiveContext,
  toAgentInterventionAnswerResult,
  type TryResolveAgentInterventionBySourceFn,
  wasInterimOpStopped,
  writeTopicStatus,
} from './utils';

export interface ToolInteractionDeps {
  get: ChatStoreGetter;
  stopPendingApproval: ChatStore['stopPendingApproval'];
  tryResolveAgentInterventionBySource: TryResolveAgentInterventionBySourceFn;
}

export const submitToolInteractionAction = async (
  deps: ToolInteractionDeps,
  toolMessageId: string,
  response: Record<string, unknown>,
  context?: ConversationContext,
  options?: {
    agentInterventionAction?: Extract<
      AgentInterventionSourceAction,
      { type: 'submit_answers' | 'submit_custom' }
    >;
    createUserMessage?: boolean;
    pluginState?: Record<string, unknown>;
    prepareLegacyFallback?: () => Promise<{
      createUserMessage?: boolean;
      pluginState?: Record<string, unknown>;
      response: Record<string, unknown>;
      toolResultContent?: string;
    }>;
    toolResultContent?: string;
  },
): Promise<void> => {
  const { get, tryResolveAgentInterventionBySource } = deps;
  const { executeClientAgent, startOperation, completeOperation } = get();

  const effectiveContext = resolveEffectiveContext(get, context);
  const { agentId, topicId, threadId, scope } = effectiveContext;

  const toolMessage = dbMessageSelectors.getDbMessageById(toolMessageId)(get());
  if (!toolMessage) return;

  const { operationId } = startOperation({
    // Carry the full effective context so the interim op is bucketed under the
    // same messageMapKey the UI queries (group / page need groupId / documentId,
    // not just agentId) — otherwise the input-loading whitelist never matches
    // there. Mirrors execServerAgentRuntime's execContext.
    context: {
      ...effectiveContext,
      messageId: toolMessageId,
    },
    type: 'submitToolInteraction',
  });

  const optimisticContext: OptimisticUpdateContext = { operationId };
  let resolvedOptions = options;
  let resolvedResponse = response;
  const shouldUseGatewayResume = await resolveGatewayResume(effectiveContext, [toolMessageId], get);

  let toolContent =
    resolvedOptions?.toolResultContent ?? `User submitted: ${JSON.stringify(resolvedResponse)}`;

  if (shouldUseGatewayResume) {
    const toolCallId = toolMessage.tool_call_id;
    if (!toolCallId) {
      console.warn(
        '[submitToolInteraction][server] tool message missing tool_call_id; skipping resume',
      );
      completeOperation(operationId);
      return;
    }
    const requestMetadata = getRequestMetadataFromMessageChain(get, toolMessageId);
    // Retire paused operations only after a successful server resume.
    const pausedOpIds = getRunningServerOps(get, effectiveContext).map((op) => op.id);
    try {
      const answerResult = toAgentInterventionAnswerResult(resolvedResponse);
      const sourceAction =
        resolvedOptions?.agentInterventionAction ??
        (answerResult ? ({ result: answerResult, type: 'submit_answers' } as const) : undefined);
      const sourceResolution = sourceAction
        ? await tryResolveAgentInterventionBySource({
            action: sourceAction,
            context: effectiveContext,
            toolMessageIds: [toolMessageId],
          })
        : { handled: false as const };

      if (discardAlreadyResolvedSource(get, sourceResolution, operationId)) return;

      if (!sourceResolution.handled) {
        const legacyFallback = await resolvedOptions?.prepareLegacyFallback?.();
        if (legacyFallback) {
          resolvedResponse = legacyFallback.response;
          resolvedOptions = { ...resolvedOptions, ...legacyFallback };
          toolContent =
            resolvedOptions.toolResultContent ??
            `User submitted: ${JSON.stringify(resolvedResponse)}`;
        }
      }

      if (
        sourceResolution.handled ||
        (await resolveConfiguredGatewayResume(effectiveContext, get))
      ) {
        emitRunResumed(get, effectiveContext, {
          operationId,
          parentMessageId: toolMessageId,
          runtimeType: 'gateway',
        });

        if (sourceResolution.handled) {
          if (sourceResolution.execution) {
            await get().executeGatewayAgent({
              context: effectiveContext,
              message: '',
              metadata: requestMetadata,
              parentMessageId: toolMessageId,
              precreatedResult: sourceResolution.execution,
            });
          }
        } else {
          await get().executeGatewayAgent({
            context: effectiveContext,
            message: '',
            metadata: requestMetadata,
            parentMessageId: toolMessageId,
            resumeToolResult: {
              content: toolContent,
              outcome: 'submitted',
              parentMessageId: toolMessageId,
              toolCallId,
              ...(resolvedOptions?.pluginState ? { pluginState: resolvedOptions.pluginState } : {}),
            },
          });
        }
        writeTopicStatus(get, effectiveContext, 'active');
        completeOpsById(get, pausedOpIds);
        completeOperation(operationId);
        return;
      }
    } catch (error) {
      const err = error as Error;
      console.error('[submitToolInteraction][server] Gateway resume failed:', err);
      get().failOperation(operationId, {
        message: err.message || 'Unknown error',
        type: 'submitToolInteraction',
      });
      throw error;
    }
  }

  const shouldCreateUserMessage = resolvedOptions?.createUserMessage !== false;
  writeTopicStatus(get, effectiveContext, 'active');
  // Park → resume: a new op continues the run paused on this tool interaction.
  emitRunResumed(get, effectiveContext, {
    operationId,
    parentMessageId: toolMessageId,
    runtimeType: 'client',
  });
  // Client runtime owns its local pending row. Gateway must leave the DB
  // row pending until resumeToolResult acquires the server-side CAS.
  await get().optimisticUpdateMessagePlugin(
    toolMessageId,
    { intervention: { status: 'approved' } },
    optimisticContext,
  );
  await get().optimisticUpdateMessageContent(
    toolMessageId,
    toolContent,
    undefined,
    optimisticContext,
  );

  if (resolvedOptions?.pluginState) {
    await get().optimisticUpdatePluginState(
      toolMessageId,
      resolvedOptions.pluginState,
      optimisticContext,
    );
  }

  const chatKey = messageMapKey({ agentId, topicId, threadId, scope });

  // A completed interaction result resumes without a synthetic user message or tool re-execution.
  if (!shouldCreateUserMessage) {
    const runInputs = await readClientRunInputs(get, effectiveContext, chatKey);
    const requestMetadata = getRequestMetadataFromMessageChain(
      get,
      toolMessageId,
      runInputs.messages,
    );

    const { state, context: initialContext } = get().internal_createAgentState({
      ...runInputs,
      agentId,
      operationId,
      parentMessageId: toolMessageId,
      threadId: threadId ?? undefined,
      topicId,
    });

    // The UI already stored the result; do not execute the intervention tool again.
    const agentRuntimeContext: AgentRuntimeContext = {
      ...initialContext,
      payload: {
        parentMessageId: toolMessageId,
      },
      phase: 'tool_result',
    };

    try {
      await executeClientAgent({
        context: effectiveContext,
        ...runInputs,
        initialContext: agentRuntimeContext,
        initialState: state,
        metadata: requestMetadata,
        parentMessageId: toolMessageId,
        parentMessageType: 'tool',
        parentOperationId: operationId,
      });
      completeOperation(operationId);
    } catch (error) {
      const err = error as Error;
      console.error('[submitToolInteraction] Error executing agent runtime:', err);
      get().failOperation(operationId, {
        message: err.message || 'Unknown error',
        type: 'submitToolInteraction',
      });
    }
    return;
  }

  // 2b. Default path: create a user message summarizing the response, resume from user
  const requestMetadata = getRequestMetadataFromMessageChain(get, toolMessageId);
  const userMessageContent = Object.values(resolvedResponse).join(', ');
  const groupId = toolMessage.groupId;
  const userMsg = await get().optimisticCreateMessage(
    {
      agentId: agentId!,
      content: userMessageContent,
      groupId: groupId ?? undefined,
      ...(requestMetadata && { metadata: requestMetadata }),
      parentId: interactionTurnParentId(toolMessage),
      role: 'user',
      threadId: threadId ?? undefined,
      topicId: topicId ?? undefined,
    },
    optimisticContext,
  );

  if (!userMsg) {
    get().failOperation(operationId, {
      message: 'Failed to create user message',
      type: 'submitToolInteraction',
    });
    return;
  }

  // Bail if a Stop landed while the synthetic user message was being created:
  // optimisticCreateMessage above is another await round-trip after the earlier
  // guard, and executeClientAgent would otherwise start a fresh child run that
  // wasn't present when the cancellation propagated.
  const runInputs = await readClientRunInputs(get, effectiveContext, chatKey);
  if (wasInterimOpStopped(get, operationId)) return;

  // 3. Resume agent from user message (not tool re-execution)
  const { state, context: initialContext } = get().internal_createAgentState({
    ...runInputs,
    agentId,
    operationId,
    parentMessageId: userMsg.id,
    threadId: threadId ?? undefined,
    topicId,
  });

  try {
    await executeClientAgent({
      context: effectiveContext,
      ...runInputs,
      initialContext,
      initialState: state,
      metadata: requestMetadata,
      parentMessageId: userMsg.id,
      parentMessageType: 'user',
      parentOperationId: operationId,
    });
    completeOperation(operationId);
  } catch (error) {
    const err = error as Error;
    console.error('[submitToolInteraction] Error executing agent runtime:', err);
    get().failOperation(operationId, {
      message: err.message || 'Unknown error',
      type: 'submitToolInteraction',
    });
  }
};

export const skipToolInteractionAction = async (
  deps: ToolInteractionDeps,
  toolMessageId: string,
  reason?: string,
  context?: ConversationContext,
  options?: { onLegacyFallback?: () => Promise<void> },
): Promise<void> => {
  const { get, tryResolveAgentInterventionBySource } = deps;
  const { executeClientAgent, startOperation, completeOperation } = get();

  const effectiveContext = resolveEffectiveContext(get, context);
  const { agentId, topicId, threadId, scope } = effectiveContext;

  const toolMessage = dbMessageSelectors.getDbMessageById(toolMessageId)(get());
  if (!toolMessage) return;

  const { operationId } = startOperation({
    // Carry the full effective context so the interim op is bucketed under the
    // same messageMapKey the UI queries (group / page need groupId / documentId,
    // not just agentId) — otherwise the input-loading whitelist never matches
    // there. Mirrors execServerAgentRuntime's execContext.
    context: {
      ...effectiveContext,
      messageId: toolMessageId,
    },
    type: 'skipToolInteraction',
  });

  const optimisticContext: OptimisticUpdateContext = { operationId };
  const shouldUseGatewayResume = await resolveGatewayResume(effectiveContext, [toolMessageId], get);

  const toolContent = reason ? `User skipped: ${reason}` : 'User skipped this question.';

  // Gateway owns the pending-row claim. Do not persist an optimistic
  // `rejected` state first: the authoritative resume endpoint deliberately
  // accepts only pending rows, so a client-side write would make its own
  // request lose the first-winner CAS.
  if (shouldUseGatewayResume) {
    const toolCallId = toolMessage.tool_call_id;
    if (!toolCallId) {
      console.warn(
        '[skipToolInteraction][server] tool message missing tool_call_id; skipping resume',
      );
      completeOperation(operationId);
      return;
    }
    const requestMetadata = getRequestMetadataFromMessageChain(get, toolMessageId);
    const pausedOpIds = getRunningServerOps(get, effectiveContext).map((op) => op.id);
    try {
      const sourceResolution = await tryResolveAgentInterventionBySource({
        action: { type: 'skip_interaction' },
        context: effectiveContext,
        toolMessageIds: [toolMessageId],
      });
      if (discardAlreadyResolvedSource(get, sourceResolution, operationId)) return;
      if (!sourceResolution.handled) await options?.onLegacyFallback?.();

      if (
        sourceResolution.handled ||
        (await resolveConfiguredGatewayResume(effectiveContext, get))
      ) {
        emitRunResumed(get, effectiveContext, {
          operationId,
          parentMessageId: toolMessageId,
          runtimeType: 'gateway',
        });
        if (sourceResolution.handled) {
          if (sourceResolution.execution) {
            await get().executeGatewayAgent({
              context: effectiveContext,
              message: '',
              metadata: requestMetadata,
              parentMessageId: toolMessageId,
              precreatedResult: sourceResolution.execution,
            });
          }
        } else {
          await get().executeGatewayAgent({
            context: effectiveContext,
            message: '',
            metadata: requestMetadata,
            parentMessageId: toolMessageId,
            resumeToolResult: {
              content: toolContent,
              outcome: 'skipped',
              parentMessageId: toolMessageId,
              rejectionReason: reason,
              toolCallId,
            },
          });
        }
        writeTopicStatus(get, effectiveContext, 'active');
        completeOpsById(get, pausedOpIds);
        completeOperation(operationId);
        return;
      }
    } catch (error) {
      const err = error as Error;
      console.error('[skipToolInteraction][server] Gateway resume failed:', err);
      get().failOperation(operationId, {
        message: err.message || 'Unknown error',
        type: 'skipToolInteraction',
      });
      throw error;
    }
  }

  writeTopicStatus(get, effectiveContext, 'active');
  // Park → resume: a new op continues the run paused on this tool interaction.
  emitRunResumed(get, effectiveContext, {
    operationId,
    parentMessageId: toolMessageId,
    runtimeType: 'client',
  });

  // 1. Mark intervention as rejected (skipped) with reason
  await get().optimisticUpdateMessagePlugin(
    toolMessageId,
    { intervention: { rejectedReason: reason, skipped: true, status: 'rejected' } },
    optimisticContext,
  );

  await get().optimisticUpdateMessageContent(
    toolMessageId,
    toolContent,
    undefined,
    optimisticContext,
  );

  // Bail if a Stop landed while the optimistic updates above were in flight,
  // before creating the synthetic user message so Stop leaves no dangling turn.
  if (wasInterimOpStopped(get, operationId)) return;

  // 2. Create a user message indicating the skip
  const chatKey = messageMapKey({ agentId, topicId, threadId, scope });
  const requestMetadata = getRequestMetadataFromMessageChain(get, toolMessageId);
  const userMessageContent = reason
    ? t('tool.intervention.skipMessageWithReason', { ns: 'chat', reason })
    : t('tool.intervention.skipMessage', { ns: 'chat' });
  const groupId = toolMessage.groupId;
  const userMsg = await get().optimisticCreateMessage(
    {
      agentId: agentId!,
      content: userMessageContent,
      groupId: groupId ?? undefined,
      ...(requestMetadata && { metadata: requestMetadata }),
      parentId: interactionTurnParentId(toolMessage),
      role: 'user',
      threadId: threadId ?? undefined,
      topicId: topicId ?? undefined,
    },
    optimisticContext,
  );

  if (!userMsg) {
    get().failOperation(operationId, {
      message: 'Failed to create user message',
      type: 'skipToolInteraction',
    });
    return;
  }

  // Bail if a Stop landed while the synthetic user message was being created:
  // optimisticCreateMessage above is another await round-trip after the guard
  // before it, and executeClientAgent would otherwise start a fresh child run
  // that wasn't present when the cancellation propagated.
  const runInputs = await readClientRunInputs(get, effectiveContext, chatKey);
  if (wasInterimOpStopped(get, operationId)) return;

  // 3. Resume agent from user message
  const { state, context: initialContext } = get().internal_createAgentState({
    ...runInputs,
    agentId,
    operationId,
    parentMessageId: userMsg.id,
    threadId: threadId ?? undefined,
    topicId,
  });

  try {
    await executeClientAgent({
      context: effectiveContext,
      ...runInputs,
      initialContext,
      initialState: state,
      metadata: requestMetadata,
      parentMessageId: userMsg.id,
      parentMessageType: 'user',
      parentOperationId: operationId,
    });
    completeOperation(operationId);
  } catch (error) {
    const err = error as Error;
    console.error('[skipToolInteraction] Error executing agent runtime:', err);
    get().failOperation(operationId, {
      message: err.message || 'Unknown error',
      type: 'skipToolInteraction',
    });
  }
};

export const cancelToolInteractionAction = async (
  deps: ToolInteractionDeps,
  toolMessageId: string,
  context?: ConversationContext,
  options?: { onLegacyFallback?: () => Promise<void> },
): Promise<void> => {
  const { get, stopPendingApproval, tryResolveAgentInterventionBySource } = deps;
  const { startOperation, completeOperation } = get();

  const effectiveContext = resolveEffectiveContext(get, context);
  const { agentId, topicId, threadId, scope } = effectiveContext;

  const toolMessage = dbMessageSelectors.getDbMessageById(toolMessageId)(get());
  if (!toolMessage) return;
  const shouldUseGatewayStop = await resolveGatewayResume(effectiveContext, [toolMessageId], get);

  const { operationId } = startOperation({
    context: {
      agentId,
      messageId: toolMessageId,
      scope,
      threadId: threadId ?? undefined,
      topicId: topicId ?? undefined,
    },
    type: 'cancelToolInteraction',
  });

  const optimisticContext = { operationId };

  // A Gateway custom cancel is terminal: recordCustomInteractionResolution
  // has already persisted the custom side effect, then this path stops the
  // authoritative parked operation and its complete sealed batch. It must
  // not merely paint the one card rejected and leave the server op waiting.
  if (shouldUseGatewayStop) {
    const batchId = toolMessage.pluginIntervention?.batchId;
    const parkedOperationId = toolMessage.pluginIntervention?.operationId;
    if (!batchId || !parkedOperationId) {
      console.warn('[cancelToolInteraction][server] missing authoritative batch identity');
      completeOperation(operationId);
      return;
    }

    const batchToolMessageIds = [
      ...new Set(
        Object.values(get().dbMessagesMap)
          .flat()
          .filter(
            (message) =>
              message.role === 'tool' &&
              message.pluginIntervention?.batchId === batchId &&
              message.pluginIntervention?.operationId === parkedOperationId,
          )
          .map(({ id }) => id),
      ),
    ];
    try {
      const sourceResolution = await tryResolveAgentInterventionBySource({
        action: { type: 'cancel_interaction' },
        context: effectiveContext,
        toolMessageIds: [toolMessageId],
      });
      if (discardAlreadyResolvedSource(get, sourceResolution, operationId)) return;
      if (!sourceResolution.handled) await options?.onLegacyFallback?.();

      if (
        sourceResolution.handled ||
        (await resolveConfiguredGatewayResume(effectiveContext, get))
      ) {
        if (!sourceResolution.handled) {
          await stopPendingApproval(
            batchToolMessageIds.length > 0 ? batchToolMessageIds : [toolMessageId],
            effectiveContext,
          );
        }
        completeOperation(operationId);
        return;
      }
    } catch (error) {
      const err = error as Error;
      get().failOperation(operationId, {
        message: err.message || 'Unknown error',
        type: 'cancelToolInteraction',
      });
      throw error;
    }
  }

  writeTopicStatus(get, effectiveContext, 'active');

  await get().optimisticUpdateMessagePlugin(
    toolMessageId,
    { intervention: { rejectedReason: 'User cancelled interaction', status: 'rejected' } },
    optimisticContext,
  );

  const toolContent = 'User cancelled this interaction.';
  await get().optimisticUpdateMessageContent(
    toolMessageId,
    toolContent,
    undefined,
    optimisticContext,
  );

  completeOperation(operationId);
};
