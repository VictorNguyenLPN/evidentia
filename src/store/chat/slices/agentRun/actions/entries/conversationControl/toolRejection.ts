import { type AgentRuntimeContext } from '@lobechat/agent-runtime';
import { type ConversationContext } from '@lobechat/types';

import { dbMessageSelectors } from '@/store/chat/slices/message/selectors';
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
  type InterventionProjection,
  resolveEffectiveContext,
  type TryResolveAgentInterventionBySourceFn,
  writeTopicStatus,
} from './utils';

export interface ToolRejectionDeps {
  get: ChatStoreGetter;
  interventions: InterventionProjection;
  tryResolveAgentInterventionBySource: TryResolveAgentInterventionBySourceFn;
}

export const rejectToolCallingAction = async (
  deps: ToolRejectionDeps,
  messageId: string,
  reason?: string,
  context?: ConversationContext,
): Promise<void> => {
  const { get, interventions, tryResolveAgentInterventionBySource } = deps;
  const { startOperation, completeOperation } = get();

  // Build effective context from provided context or global state
  const effectiveContext = resolveEffectiveContext(get, context);
  const { agentId, topicId, threadId, scope } = effectiveContext;

  const toolMessage = dbMessageSelectors.getDbMessageById(messageId)(get());
  if (!toolMessage) return;

  // Create an operation to carry the context for optimistic updates
  const { operationId } = startOperation({
    context: {
      agentId,
      messageId,
      scope,
      threadId: threadId ?? undefined,
      topicId: topicId ?? undefined,
    },
    type: 'rejectToolCalling',
  });

  const optimisticContext = { operationId };
  const rollbackLocalDecision = interventions.applyLocalDecision(
    [messageId],
    { rejectedReason: reason, status: 'rejected' },
    optimisticContext,
  );
  const shouldUseGatewayResume = await resolveGatewayResume(effectiveContext, [messageId], get);

  const toolContent = reason
    ? `User reject this tool calling with reason: ${reason}`
    : 'User reject this tool calling without reason';
  const requestMetadata = getRequestMetadataFromMessageChain(get, messageId);

  if (shouldUseGatewayResume) {
    const toolCallId = toolMessage.tool_call_id;
    if (!toolCallId) {
      console.warn(
        '[rejectToolCalling][server] tool message missing tool_call_id; skipping resume',
      );
      rollbackLocalDecision();
      completeOperation(operationId);
      return;
    }
    const pausedOpIds = getRunningServerOps(get, effectiveContext).map((op) => op.id);
    try {
      const sourceResolution = await tryResolveAgentInterventionBySource({
        action: { reason, type: 'reject_continue' },
        context: effectiveContext,
        toolMessageIds: [messageId],
      });
      if (discardAlreadyResolvedSource(get, sourceResolution, operationId)) return;

      if (
        sourceResolution.handled ||
        (await resolveConfiguredGatewayResume(effectiveContext, get))
      ) {
        // Park → resume: the new gateway op continues the run paused on this tool.
        emitRunResumed(get, effectiveContext, {
          operationId,
          parentMessageId: messageId,
          runtimeType: 'gateway',
        });
        if (sourceResolution.handled) {
          if (sourceResolution.execution) {
            await get().executeGatewayAgent({
              context: effectiveContext,
              message: '',
              metadata: requestMetadata,
              parentMessageId: messageId,
              precreatedResult: sourceResolution.execution,
            });
          }
        } else {
          await get().executeGatewayAgent({
            context: effectiveContext,
            message: '',
            metadata: requestMetadata,
            parentMessageId: messageId,
            resumeApproval: {
              decision: 'rejected_continue',
              parentMessageId: messageId,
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
      console.error('[rejectToolCalling][server] Gateway resume failed:', err);
      rollbackLocalDecision();
      get().failOperation(operationId, {
        message: err.message || 'Unknown error',
        type: 'rejectToolCalling',
      });
      throw error;
    }
  }

  writeTopicStatus(get, effectiveContext, 'active');
  await interventions.settleAfter([messageId], async () => {
    await get().optimisticUpdateMessagePlugin(
      toolMessage.id,
      { intervention: { rejectedReason: reason, status: 'rejected' } },
      optimisticContext,
    );
    await get().optimisticUpdateMessageContent(
      messageId,
      toolContent,
      undefined,
      optimisticContext,
    );
  });

  completeOperation(operationId);
};

export const rejectAndContinueToolCallingAction = async (
  deps: ToolRejectionDeps,
  messageId: string,
  reason?: string,
  context?: ConversationContext,
): Promise<void> => {
  const { get, interventions, tryResolveAgentInterventionBySource } = deps;
  const toolMessage = dbMessageSelectors.getDbMessageById(messageId)(get());
  if (!toolMessage) return;

  const { executeClientAgent, startOperation, completeOperation } = get();

  // Build effective context from provided context or global state
  const effectiveContext = resolveEffectiveContext(get, context);
  const { agentId, topicId, threadId, scope } = effectiveContext;

  // Server-mode: start a **new** Gateway op with `decision='rejected_continue'`.
  // Server persists the rejection on the target tool message and resumes
  // the LLM loop with the rejection content surfaced as user feedback.
  // Skip the client-mode `rejectToolCalling` chain below — that would fire
  // a duplicate halting `reject` before this continue signal.
  const rollbackLocalDecision = interventions.applyLocalDecision(
    [messageId],
    { rejectedReason: reason, status: 'rejected' },
    { context: effectiveContext },
  );
  if (await resolveGatewayResume(effectiveContext, [messageId], get)) {
    const requestMetadata = getRequestMetadataFromMessageChain(get, messageId);
    const toolCallId = toolMessage.tool_call_id;
    if (!toolCallId) {
      console.warn(
        '[rejectAndContinueToolCalling][server] tool message missing tool_call_id; skipping resume',
      );
      rollbackLocalDecision();
      return;
    }

    const pausedOpIds = getRunningServerOps(get, effectiveContext).map((op) => op.id);
    const { operationId } = startOperation({
      context: {
        agentId,
        messageId,
        scope,
        threadId: threadId ?? undefined,
        topicId: topicId ?? undefined,
      },
      type: 'rejectToolCalling',
    });

    try {
      const sourceResolution = await tryResolveAgentInterventionBySource({
        action: { reason, type: 'reject_continue' },
        context: effectiveContext,
        toolMessageIds: [messageId],
      });
      if (discardAlreadyResolvedSource(get, sourceResolution, operationId)) return;

      if (
        sourceResolution.handled ||
        (await resolveConfiguredGatewayResume(effectiveContext, get))
      ) {
        // Park → resume: the new gateway op continues the run paused on this tool.
        emitRunResumed(get, effectiveContext, {
          operationId,
          parentMessageId: messageId,
          runtimeType: 'gateway',
        });
        if (sourceResolution.handled) {
          if (sourceResolution.execution) {
            await get().executeGatewayAgent({
              context: effectiveContext,
              message: '',
              metadata: requestMetadata,
              parentMessageId: messageId,
              precreatedResult: sourceResolution.execution,
            });
          }
        } else {
          await get().executeGatewayAgent({
            context: effectiveContext,
            message: '',
            metadata: requestMetadata,
            parentMessageId: messageId,
            resumeApproval: {
              decision: 'rejected_continue',
              parentMessageId: messageId,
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
      completeOperation(operationId);
    } catch (error) {
      const err = error as Error;
      console.error('[rejectAndContinueToolCalling][server] Gateway resume failed:', err);
      rollbackLocalDecision();
      get().failOperation(operationId, {
        message: err.message || 'Unknown error',
        type: 'rejectToolCalling',
      });
      throw error;
    }
  }

  // Client-mode path: reject first (persists rejection + updates content),
  // then spin up a local runtime with phase='user_input' to continue.
  await get().rejectToolCalling(messageId, reason, context);

  // Create an operation to manage the continue execution
  const { operationId } = startOperation({
    context: {
      agentId,
      messageId,
      scope,
      threadId: threadId ?? undefined,
      topicId: topicId ?? undefined,
    },
    type: 'rejectToolCalling',
  });

  // Park → resume: this local op continues the run paused on the rejected tool.
  emitRunResumed(get, effectiveContext, {
    operationId,
    parentMessageId: messageId,
    runtimeType: 'client',
  });

  // Get current messages for state construction using context
  const chatKey = messageMapKey({ agentId, topicId, threadId, scope });
  const runInputs = await readClientRunInputs(get, effectiveContext, chatKey);
  const requestMetadata = getRequestMetadataFromMessageChain(get, messageId, runInputs.messages);

  // Create agent state and context to continue from rejected tool message
  const { state, context: initialContext } = get().internal_createAgentState({
    ...runInputs,
    agentId,
    operationId,
    parentMessageId: messageId,
    threadId: threadId ?? undefined,
    topicId,
  });

  // Override context with 'userInput' phase to continue as if user provided feedback
  const agentRuntimeContext: AgentRuntimeContext = {
    ...initialContext,
    phase: 'user_input',
  };

  // Execute agent runtime from rejected tool message position to continue
  try {
    await executeClientAgent({
      context: effectiveContext,
      ...runInputs,
      initialContext: agentRuntimeContext,
      initialState: state,
      metadata: requestMetadata,
      parentMessageId: messageId,
      parentMessageType: 'tool',
      // Pass parent operation ID to establish parent-child relationship
      parentOperationId: operationId,
    });
    completeOperation(operationId);
  } catch (error) {
    const err = error as Error;
    console.error('[rejectAndContinueToolCalling] Error executing agent runtime:', err);
    get().failOperation(operationId, {
      message: err.message || 'Unknown error',
      type: 'rejectToolCalling',
    });
  }
};
