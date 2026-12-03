import { type ConversationContext } from '@lobechat/types';

import {
  type AgentInterventionSourceAction,
  aiAgentService,
  type ResolveAgentInterventionBySourceResult,
} from '@/services/aiAgent';
import { shareChatService } from '@/services/shareChat';
import { dbMessageSelectors } from '@/store/chat/slices/message/selectors';

import {
  canonicalizeResolutionPayload,
  type ChatStoreGetter,
  type InterventionProjection,
} from './utils';

export const tryResolveAgentInterventionBySourceAction = async (
  deps: {
    get: ChatStoreGetter;
    interventions: InterventionProjection;
    resolutionRequestIds: Map<string, string>;
  },
  params: {
    action: AgentInterventionSourceAction;
    context?: ConversationContext;
    toolMessageIds: string[];
  },
): Promise<ResolveAgentInterventionBySourceResult> => {
  const { get, interventions, resolutionRequestIds } = deps;

  const targets = params.toolMessageIds.map((toolMessageId) => {
    const message = dbMessageSelectors.getDbMessageById(toolMessageId)(get());
    return {
      batchId: message?.pluginIntervention?.batchId,
      operationId: message?.pluginIntervention?.operationId,
      toolCallId: message?.tool_call_id,
      toolMessageId,
    };
  });
  const first = targets[0];
  if (
    !first?.batchId ||
    !first.operationId ||
    targets.some(
      (target) =>
        !target.toolCallId ||
        target.batchId !== first.batchId ||
        target.operationId !== first.operationId,
    )
  ) {
    return { handled: false };
  }

  const sourceTargets = targets.map(({ toolCallId, toolMessageId }) => ({
    toolCallId: toolCallId!,
    toolMessageId,
  }));
  const resolutionKey = JSON.stringify(
    canonicalizeResolutionPayload({
      action: params.action,
      batchId: first.batchId,
      operationId: first.operationId,
      targets: sourceTargets,
    }),
  );
  const resolutionRequestId =
    resolutionRequestIds.get(resolutionKey) ?? globalThis.crypto.randomUUID();
  resolutionRequestIds.set(resolutionKey, resolutionRequestId);

  const sourceParams = {
    action: params.action,
    batchId: first.batchId,
    operationId: first.operationId,
    resolutionRequestId,
    targets: sourceTargets,
  };
  // A share visitor answers their own share run through the share-authorized
  // mirror; the owner-scoped endpoint would reject them.
  const agentShareId = params.context?.agentShareId;
  const result = agentShareId
    ? params.context?.topicId
      ? await shareChatService.resolveInterventionBySource(
          agentShareId,
          params.context.topicId,
          sourceParams,
        )
      : ({ handled: false } as const)
    : await aiAgentService.resolveAgentInterventionBySource(sourceParams);
  if (result.handled) {
    resolutionRequestIds.delete(resolutionKey);
    // The server owns the decision now: keep a claimed one, undo a lost one before the refresh.
    if (result.state === 'claimed') interventions.settle(params.toolMessageIds);
    else interventions.rollback(params.toolMessageIds);
    if (result.state === 'claimed' && params.context) {
      for (const id of params.toolMessageIds) {
        get().internal_confirmQuestionSubmission(id, params.action, params.context);
      }
    }
    if (result.state === 'already_resolved' && params.context) {
      const submittingQuestions = params.toolMessageIds.filter(
        (id) => get().questionSubmissions[id],
      );
      if (submittingQuestions.length > 0) {
        await Promise.all(
          submittingQuestions.map((id) => get().checkQuestionSubmission(id, params.context!)),
        );
      } else {
        await get().refreshMessages(params.context);
      }
    }
  }
  return result;
};
