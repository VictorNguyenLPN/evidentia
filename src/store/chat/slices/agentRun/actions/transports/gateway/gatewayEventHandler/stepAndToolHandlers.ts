import type {
  AgentInterventionRequestData,
  AgentInterventionResponseData,
  AgentStreamEvent,
  MessagePatchData,
  StepCompleteData,
  ToolEndData,
  ToolStartData,
} from '@lobechat/agent-gateway-client';
import type { UIChatMessage } from '@lobechat/types';
import { isRecord, pickNonEmptyString } from '@lobechat/utils/object';

import { didToolMutateWorkView } from '@/services/work';
import { notifyDesktopHumanApprovalRequired } from '@/store/chat/utils/desktopNotification';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';

import { applyMessagePatch } from '../messagePatch';
import { applyStepMetrics } from '../stepMetrics';
import { resolveStepSideEvent } from '../stepSideEvent';
import {
  dispatchOnAfterCall,
  dispatchOnBeforeCall,
  getToolId,
  unwrapToolPayload,
} from './toolHooks';
import type { GatewayHandlerContext } from './types';

export const handleToolStart = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  const data = event.data as ToolStartData | undefined;
  const startedToolCallId =
    getToolId(data?.toolCalling) ||
    (isRecord(data) ? pickNonEmptyString(data.toolCallId) : undefined);
  if (startedToolCallId) ctx.completedToolStateCallIds.delete(startedToolCallId);
  ctx.enqueue(async () => {
    await dispatchOnBeforeCall(data, ctx.context.topicId ?? undefined).catch(console.error);
  });
};

export const handleInterventionRequest = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  const data = event.data as AgentInterventionRequestData | undefined;
  if (!data?.toolCallId) return;

  ctx.pendingInterventionToolCallIds.add(data.toolCallId);
  ctx.writeTopicStatus('waitingForHuman');
  void notifyDesktopHumanApprovalRequired(ctx.get, ctx.context);

  ctx.enqueue(async () => {
    await ctx.refreshMessagesFromDb({ skipWorks: true }).catch(console.error);
    ctx.state.hasStreamedContent = true;
  });
};

export const handleInterventionResponse = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  const data = event.data as AgentInterventionResponseData | undefined;
  if (!data?.toolCallId) return;

  if (data.resolutionRequestId && data.producerAck !== true) {
    ctx.pendingInterventionToolCallIds.add(data.toolCallId);
    ctx.writeTopicStatus('waitingForHuman');
    ctx.enqueue(async () => {
      const toolMessage = ctx.getToolMessageByCallId(data.toolCallId);
      if (!toolMessage) return;
      const intervention = {
        ...toolMessage.pluginIntervention,
        resolving: true,
        status: 'pending' as const,
      };

      ctx.get().internal_dispatchMessage(
        {
          id: toolMessage.id,
          type: 'updateMessage',
          value: { pluginIntervention: intervention },
        },
        { context: ctx.context },
      );
      if (toolMessage.parentId && toolMessage.tool_call_id) {
        ctx.get().internal_dispatchMessage(
          {
            id: toolMessage.parentId,
            tool_call_id: toolMessage.tool_call_id,
            type: 'updateMessageTools',
            value: { intervention },
          },
          { context: ctx.context },
        );
      }
    });
    return;
  }

  ctx.pendingInterventionToolCallIds.delete(data.toolCallId);
  ctx.enqueue(async () => {
    await ctx.refreshMessagesFromDb({ skipWorks: true }).catch(console.error);
    if (ctx.pendingInterventionToolCallIds.size === 0) ctx.writeTopicStatus('running');
  });
};

export const handleStepStart = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  const data = event.data as {
    messageRevision?: number;
    pendingToolsCalling?: unknown[];
    phase?: string;
    requiresApproval?: boolean;
    uiMessages?: UIChatMessage[];
  };

  if (typeof data?.messageRevision === 'number') {
    ctx.state.lastStepStartRevision = data.messageRevision;
    ctx.refreshGate.markRevisionSeen();
  }
  if (
    typeof data?.messageRevision === 'number' &&
    data.messageRevision !== ctx.state.lastMessagePatchRevision
  ) {
    ctx.enqueue(async () => {
      const messages = await ctx.refreshMessagesFromDb({ skipWorks: true }).catch((error) => {
        console.error(error);
        return undefined;
      });
      if (messages) ctx.state.lastMessagePatchRevision = data.messageRevision!;
    });
  }

  const update = ctx.get().updateOperationMetadata;
  applyStepMetrics(update, ctx.operationId, event.stepIndex, (event.data as any)?.llmCalls);

  if (Array.isArray(data?.uiMessages)) {
    ctx.applyPushedSnapshot(data.uiMessages, {
      action: 'gateway/step_start',
      preserveWorks: true,
    });
  }

  if (data?.phase === 'human_approval' && data.requiresApproval && data.pendingToolsCalling) {
    void notifyDesktopHumanApprovalRequired(ctx.get, ctx.context);
    ctx.writeTopicStatus('waitingForHuman');
  }
};

export const handleMessagePatch = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  const patch = event.data as MessagePatchData;
  ctx.refreshGate.markRevisionSeen();
  if (patch.revision <= ctx.state.lastMessagePatchRevision) return;

  const current = ctx.get().dbMessagesMap[messageMapKey(ctx.context)] ?? [];
  const next =
    patch.revision === ctx.state.lastMessagePatchRevision + 1
      ? applyMessagePatch(current, patch)
      : undefined;

  if (next) {
    ctx.applyPushedSnapshot(next, { action: 'gateway/message_patch', preserveWorks: true });
    ctx.state.lastMessagePatchRevision = patch.revision;
    ctx.state.hasStreamedContent = true;
  } else {
    ctx.enqueue(async () => {
      const messages = await ctx.refreshMessagesFromDb({ skipWorks: true }).catch((error) => {
        console.error(error);
        return undefined;
      });
      if (messages) ctx.state.lastMessagePatchRevision = patch.revision;
    });
  }
};

export const handleToolEnd = (ctx: GatewayHandlerContext, event: AgentStreamEvent) => {
  const data = event.data as ToolEndData | undefined;
  const completedToolCallId =
    getToolId(unwrapToolPayload(data?.payload)) ||
    (isRecord(data) ? pickNonEmptyString(data.toolCallId) : undefined);
  if (completedToolCallId) {
    ctx.completedToolStateCallIds.add(completedToolCallId);
    ctx.latestToolStateByCallId.delete(completedToolCallId);
  }
  const toolEndNeedsRefresh = ctx.refreshGate.toolEnd(event);
  ctx.enqueue(async () => {
    const maybeRefresh = toolEndNeedsRefresh()
      ? ctx.refreshMessagesFromDb({ skipWorks: true }).catch(console.error)
      : Promise.resolve();
    const payload = unwrapToolPayload(data?.payload);
    const result = data?.result as { state?: unknown; workRegistration?: unknown } | undefined;
    if (
      didToolMutateWorkView({
        apiName: typeof payload?.apiName === 'string' ? payload.apiName : undefined,
        identifier: typeof payload?.identifier === 'string' ? payload.identifier : undefined,
        result,
        succeeded: data?.isSuccess === true,
        workRegistration: Boolean(result?.workRegistration),
      })
    ) {
      ctx.state.shouldRefreshWorkViews = true;
    }

    await Promise.all([
      maybeRefresh,
      dispatchOnAfterCall(data, ctx.context.topicId ?? undefined).catch(console.error),
    ]);
  });
};

export const handleStepCompleteOrBackgroundTask = (
  ctx: GatewayHandlerContext,
  event: AgentStreamEvent,
) => {
  const sideEvent = resolveStepSideEvent(ctx.get, event, ctx.context, ctx.dispatchContext);
  const data = event.data as StepCompleteData | undefined;
  if (sideEvent) {
    if (sideEvent.apply) ctx.enqueue(sideEvent.apply);
    return;
  }

  applyStepMetrics(ctx.get().updateOperationMetadata, ctx.operationId, undefined, data?.llmCalls);

  if (data?.phase === 'execution_complete') {
    ctx.enqueue(async () => {
      void ctx.emitAgentSignal({
        payload: {
          agentId: ctx.context.agentId,
          operationId: ctx.operationId,
          stepIndex: event.stepIndex,
          topicId: ctx.context.topicId ?? undefined,
        },
        sourceId: `${ctx.operationId}:gateway:step_complete:${event.stepIndex}`,
        sourceType: 'client.gateway.step_complete',
      });
      if (ctx.refreshGate.completionNeedsRefresh(event)) {
        await ctx.refreshMessagesFromDb({ skipWorks: true }).catch(console.error);
      }
    });
  }
};
