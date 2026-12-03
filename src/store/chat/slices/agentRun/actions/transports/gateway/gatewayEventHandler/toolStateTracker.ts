import type { ToolStateChunkData } from '@lobechat/agent-gateway-client';

import type { GatewayHandlerContext } from './types';

const applyLatestToolState = (
  ctx: GatewayHandlerContext,
  toolCallId: string,
  reapplyAfterRefetch = false,
): boolean => {
  const latest = ctx.latestToolStateByCallId.get(toolCallId);
  if (ctx.state.terminalState || ctx.completedToolStateCallIds.has(toolCallId)) return true;
  const toolMessage = ctx.getToolMessageByCallId(toolCallId);
  if (!latest || !toolMessage) return false;

  const storedSeq =
    toolMessage.metadata?.heterogeneousToolStateOperationId === latest.operationId &&
    typeof toolMessage.metadata.heterogeneousToolStateSeq === 'number'
      ? toolMessage.metadata.heterogeneousToolStateSeq
      : 0;
  const inMemorySeq = ctx.lastAppliedToolStateSeqByCallId.get(toolCallId) ?? 0;

  // A bootstrap refetch can replace an optimistic seq=4 with DB seq=3. In
  // that path the message's own watermark, not the in-memory map, decides
  // whether the cached latest snapshot must be re-applied.
  if (latest.snapshotSeq <= storedSeq) {
    ctx.lastAppliedToolStateSeqByCallId.set(toolCallId, Math.max(inMemorySeq, storedSeq));
    return true;
  }
  if (!reapplyAfterRefetch && latest.snapshotSeq <= inMemorySeq) return true;

  ctx.lastAppliedToolStateSeqByCallId.set(toolCallId, latest.snapshotSeq);
  ctx.get().internal_dispatchMessage(
    {
      id: toolMessage.id,
      metadata: {
        heterogeneousToolStateOperationId: latest.operationId,
        heterogeneousToolStateSeq: latest.snapshotSeq,
      },
      type: 'replaceMessagePluginState',
      value: latest.pluginState,
    },
    ctx.dispatchContext,
  );
  return true;
};

export const scheduleToolState = (
  ctx: GatewayHandlerContext,
  data: ToolStateChunkData,
  eventOperationId: string | undefined,
  bootstrapRetry = false,
): void => {
  if (ctx.completedToolStateCallIds.has(data.toolCallId)) return;

  const stateOperationId = eventOperationId || ctx.gatewayOperationId;
  const previous = ctx.latestToolStateByCallId.get(data.toolCallId);
  if (!bootstrapRetry) {
    if (previous?.operationId === stateOperationId && data.snapshotSeq <= previous.snapshotSeq) {
      return;
    }

    // Cache synchronously. A later seq can now overtake an in-flight bootstrap
    // read; the bootstrap completion always reapplies this map's newest value.
    ctx.latestToolStateByCallId.set(data.toolCallId, { ...data, operationId: stateOperationId });
  }

  if (ctx.getToolMessageByCallId(data.toolCallId)) {
    ctx.enqueue(() => {
      applyLatestToolState(ctx, data.toolCallId);
    });
    return;
  }

  if (ctx.toolStateBootstrapPromiseByCallId.has(data.toolCallId)) return;

  let reconciled = false;
  const bootstrapSnapshotSeq = data.snapshotSeq;
  // Bootstrap reconciliation is part of the same queue as tool_end. If this
  // read finishes late, the terminal refresh must still run after it so an
  // intermediate DB snapshot can never become the last store replacement.
  const bootstrapPromise = ctx.enqueue(async () => {
    if (!ctx.getToolMessageByCallId(data.toolCallId)) {
      await ctx.refreshMessagesFromDb({ skipWorks: true }).catch(console.error);
    }
    reconciled = applyLatestToolState(ctx, data.toolCallId, true);
  });
  const trackedBootstrapPromise = bootstrapPromise.finally(() => {
    ctx.toolStateBootstrapPromiseByCallId.delete(data.toolCallId);

    const latest = ctx.latestToolStateByCallId.get(data.toolCallId);
    // A newer snapshot may have arrived while a failed/empty bootstrap was
    // in flight. Retry for that newer state, but never spin on the same seq.
    if (
      !reconciled &&
      !ctx.state.terminalState &&
      !ctx.completedToolStateCallIds.has(data.toolCallId) &&
      latest &&
      latest.snapshotSeq > bootstrapSnapshotSeq
    ) {
      scheduleToolState(ctx, latest, latest.operationId, true);
    }
  });
  ctx.toolStateBootstrapPromiseByCallId.set(data.toolCallId, trackedBootstrapPromise);
};
