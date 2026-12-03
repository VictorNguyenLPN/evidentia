import type { ChatTopic, ChatTopicStatus, ConversationContext } from '@lobechat/types';

import { aiAgentService } from '@/services/aiAgent';
import { shareChatService } from '@/services/shareChat';
import { topicService } from '@/services/topic';
import { operationSelectors } from '@/store/chat/slices/operation/selectors';
import {
  SETTLEABLE_TOPIC_RUN_OPERATION_TYPES,
  TOPIC_VISIBLY_RUNNING_OPERATION_TYPES,
} from '@/store/chat/slices/operation/types';
import type { ChatStore } from '@/store/chat/store';
import { isInterventionRunActive } from '@/store/chat/utils/interventionSync';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { topicMapKey, type TopicMapScope } from '@/store/chat/utils/topicMapKey';

import { scheduleQueuedFollowUp } from '../../lifecycle/queuedFollowUp';
import { retireLocalRowIfServerSettled } from './externalProducerSettle';
import * as serverSteerQueue from './serverSteerQueue';
import type { ClearLocalRunningOperationParams, GatewayGetter } from './types';

/**
 * Grace period before an unbacked local run op may be retired. Covers the
 * dispatch window where this tab's op exists but the server has not yet
 * published its own `runningOperation` / `running` status.
 */
export const LOCAL_RUN_SETTLE_MIN_AGE_MS = 30_000;

export const isLiveLocalRuntimeOp = (op: ChatStore['operations'][string]): boolean =>
  SETTLEABLE_TOPIC_RUN_OPERATION_TYPES.includes(op.type) &&
  op.status === 'running' &&
  !op.metadata.isAborting &&
  !!op.metadata.serverOperationId;

export const hasOtherLiveRunOnTopic = (
  get: GatewayGetter,
  topicId: string,
  serverOperationId: string,
): boolean => {
  const { operations, operationsByType } = get();

  const belongsToRun = (op: (typeof operations)[string] | undefined): boolean => {
    let current = op;
    while (current) {
      if (current.metadata.serverOperationId === serverOperationId) return true;
      current = current.parentOperationId ? operations[current.parentOperationId] : undefined;
    }
    return false;
  };

  return TOPIC_VISIBLY_RUNNING_OPERATION_TYPES.some((type) =>
    (operationsByType?.[type] ?? []).some((id) => {
      const op = operations?.[id];
      return (
        !!op &&
        op.status === 'running' &&
        !op.metadata.isAborting &&
        op.context.topicId === topicId &&
        !belongsToRun(op)
      );
    }),
  );
};

/**
 * Clear the client-store copy of `topic.metadata.runningOperation`.
 *
 * @returns Whether a terminal status was written without a local marker — the
 * only case whose ownership still needs the server's confirmation (see
 * `restoreRunningOnSettleConflict`).
 */
export const clearLocalRunningOperationAction = (
  get: GatewayGetter,
  params: ClearLocalRunningOperationParams,
): boolean => {
  const { topicId, operationId, agentId, groupId, scope, status } = params;
  const state = get();
  const key = topicMapKey({
    agentId: agentId ?? state.activeAgentId,
    groupId: groupId ?? state.activeGroupId,
    scope,
  });
  const existingTopic = state.topicDataMap[key]?.items?.find((t) => t.id === topicId);
  if (!existingTopic) return false;

  // Ownership guard: a stale session's completion must not clobber a newer
  // run's row (neither the metadata clear nor the status write).
  const markerOperationId = existingTopic.metadata?.runningOperation?.operationId;
  if (markerOperationId && markerOperationId !== operationId) return false;
  if (!markerOperationId && hasOtherLiveRunOnTopic(get, topicId, operationId)) return false;

  if (markerOperationId) {
    state.internal_dispatchTopic({
      agentId,
      groupId,
      id: topicId,
      scope,
      type: 'updateTopic',
      value: { metadata: { ...existingTopic.metadata, runningOperation: null } },
    });
  }

  // Routed through `internal_pinTopicStatus`, not a bare dispatch: it also
  // registers the pending-write pin so a topic-list refetch racing in
  // behind this reconciles to this status instead of reapplying 'running'.
  if (!status) return false;
  state.internal_pinTopicStatus?.({ agentId, groupId, scope, status, topicId });
  return !markerOperationId;
};

/**
 * Await the server settle and undo a markerless local status write that the
 * server proves wrong.
 */
export const restoreRunningOnSettleConflict = (
  get: GatewayGetter,
  settle: ReturnType<typeof topicService.settleRunningOperation> | undefined,
  settledWithoutMarker: boolean,
  target: { agentId?: string; groupId?: string; topicId: string },
): void => {
  if (!settle) return;

  settle
    .then((result) => {
      if (!settledWithoutMarker || result?.status !== 'conflict') return;

      const state = get();
      state.internal_pinTopicStatus?.({ ...target, status: 'running' });
      // Revalidate the run's own bucket — the user may have switched agents
      // since — so that row receives the newer run's reconnect marker.
      return state.refreshTopic?.(
        topicMapKey({
          agentId: target.agentId ?? state.activeAgentId,
          groupId: target.groupId ?? state.activeGroupId,
        }),
      );
    })
    .catch(console.error);
};

export const retireExternalRow = (
  get: GatewayGetter,
  clearLocalRunningOperation: (params: ClearLocalRunningOperationParams) => boolean,
  params: {
    agentId?: string;
    groupId?: string;
    operationId: string;
    topicId: string;
  },
): void => {
  void retireLocalRowIfServerSettled({
    clear: (status) => clearLocalRunningOperation({ ...params, status }),
    isViewing: () => get().activeTopicId === params.topicId,
    readTopic: () => topicService.getTopicDetail(params.topicId),
  });
  if (!params.groupId) serverSteerQueue.resumeClientHeldQueue(get, params);
};

export const isRunOverAfterSilentEnd = async (params: {
  agentShareId?: string;
  heteroType?: string | null;
  serverOperationId: string;
  topicId?: string;
}): Promise<boolean> => {
  const { agentShareId, heteroType, serverOperationId, topicId } = params;
  // Only a run that declares itself an ordinary server run may be retired from
  // here. `undefined` (an older marker that omits the field, mid rolling deploy)
  // stays fail-safe: unknown is not proof that it ran on the server.
  if (!topicId || heteroType !== null) return false;

  if (agentShareId) {
    try {
      const topics = await shareChatService.getTopics(agentShareId);
      // The row is gone, or the share-authorized projection names no run on the
      // topic: both prove this run is over.
      return !topics?.find((topic) => topic.id === topicId)?.runningOperation;
    } catch (error) {
      console.error('[Gateway] Silent-end share topic read failed:', error);
      return false;
    }
  }

  let detail: ChatTopic | null;
  try {
    detail = await topicService.getTopicDetail(topicId);
  } catch (error) {
    console.error('[Gateway] Silent-end topic read failed:', error);
    return false;
  }
  if (!detail) return false;

  const runningOperation = detail.metadata?.runningOperation;
  if (!runningOperation) return true;
  if (runningOperation.operationId === serverOperationId) return false;

  // A member continuation rides the supervisor's root marker instead of owning
  // one: while the run still lists this operation as its child, the run is alive.
  return !runningOperation.childOperations?.some(
    (child) => child.operationId === serverOperationId,
  );
};

const getSettleableLocalRuntimeOps = (get: GatewayGetter, topicId: string) => {
  const now = Date.now();

  return Object.values(get().operations).filter(
    (op) =>
      isLiveLocalRuntimeOp(op) &&
      op.context.topicId === topicId &&
      typeof op.metadata.startTime === 'number' &&
      now - op.metadata.startTime >= LOCAL_RUN_SETTLE_MIN_AGE_MS,
  );
};

const drainQueuedFollowUpForSettledRun = async (
  get: GatewayGetter,
  op: ChatStore['operations'][string],
  drainedContextKeys: Set<string>,
): Promise<void> => {
  if (!op.context.agentId) return;

  const context = op.context as ConversationContext;
  const contextKey = messageMapKey(context);

  // Nothing queued behind this run → nothing to rescue, and no reason to pay
  // for the server read below.
  if (drainedContextKeys.has(contextKey)) return;
  if (!get().queuedMessages?.[contextKey]?.length) return;

  // A newer turn in this context already owns the queue (the user sent it, or
  // another run started) — leave the drain to it.
  if (operationSelectors.hasNewerConversationOperation(op.id, context)(get())) return;

  const serverOperationId = op.metadata.serverOperationId;
  if (!serverOperationId) return;

  const outcome = await aiAgentService
    .getOperationStatus({ operationId: serverOperationId })
    .catch(() => null);
  if (outcome?.isCompleted !== true) return;

  drainedContextKeys.add(contextKey);
  scheduleQueuedFollowUp(get, context, op.id);
};

export const settleUnbackedTopicRunsAction = async (
  deps: {
    cleanupGatewayConnection: (operationId: string) => void;
    clearLocalRunningOperation: (params: ClearLocalRunningOperationParams) => boolean;
    get: GatewayGetter;
  },
  params: {
    agentId?: string;
    groupId?: string;
    scope?: TopicMapScope;
    topicId: string;
  },
): Promise<number> => {
  const { cleanupGatewayConnection, clearLocalRunningOperation, get } = deps;
  const { topicId } = params;
  if (!topicId) return 0;

  // Cheap local pre-check first: without a candidate there is nothing to
  // settle, and no reason to pay for a server read.
  const candidates = getSettleableLocalRuntimeOps(get, topicId);
  if (candidates.length === 0) return 0;

  // A missing / unreadable row is not evidence the run ended — leave the ops
  // alone rather than settling them on an absent answer.
  const topic = await topicService.getTopicDetail(topicId).catch(() => undefined);
  if (!topic || isInterventionRunActive(topic)) return 0;

  const viewing = get().activeTopicId === topicId;
  const terminalStatus: ChatTopicStatus = viewing ? 'active' : (topic.status ?? 'active');

  let settled = 0;
  const drainedContextKeys = new Set<string>();
  for (const op of candidates) {
    // A terminal frame may have landed while the read was in flight.
    if (get().operations[op.id]?.status !== 'running') continue;

    const serverOperationId = op.metadata.serverOperationId;
    if (!serverOperationId) continue;

    get().completeOperation(op.id);

    get().gatewayConnections[serverOperationId]?.client?.disconnect();
    cleanupGatewayConnection(serverOperationId);

    clearLocalRunningOperation({
      agentId: params.agentId,
      groupId: params.groupId,
      operationId: serverOperationId,
      scope: params.scope,
      status: terminalStatus,
      topicId,
    });
    settled++;

    await drainQueuedFollowUpForSettledRun(get, op, drainedContextKeys);
  }

  return settled;
};

export const settleAllUnbackedTopicRunsAction = async (
  get: GatewayGetter,
  settleUnbackedTopicRuns: (params: {
    agentId?: string;
    groupId?: string;
    scope?: TopicMapScope;
    topicId: string;
  }) => Promise<number>,
): Promise<number> => {
  const candidates = new Map<
    string,
    { agentId?: string; groupId?: string; scope?: TopicMapScope; topicId: string }
  >();
  for (const op of Object.values(get().operations)) {
    if (!isLiveLocalRuntimeOp(op)) continue;

    const { agentId, groupId, topicId } = op.context;
    if (!topicId) continue;

    const scope: TopicMapScope | undefined =
      op.context.scope === 'group' && groupId ? 'group' : undefined;

    const key = `${agentId ?? ''}|${groupId ?? ''}|${scope ?? ''}|${topicId}`;
    if (!candidates.has(key)) candidates.set(key, { agentId, groupId, scope, topicId });
  }
  if (candidates.size === 0) return 0;

  const settled = await Promise.all(
    [...candidates.values()].map((candidate) => settleUnbackedTopicRuns(candidate)),
  );

  return settled.reduce((sum, count) => sum + count, 0);
};
