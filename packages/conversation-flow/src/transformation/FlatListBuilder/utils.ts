import { isInThreadScope } from '../../indexing';
import type { Message } from '../../types';
import type { FlatListContext, FlatListWork } from './types';

const USAGE_PERFORMANCE_METADATA_KEYS = new Set([
  'acceptedPredictionTokens',
  'cost',
  'duration',
  'inputAudioTokens',
  'inputCacheMissTokens',
  'inputCachedTokens',
  'inputCitationTokens',
  'inputImageTokens',
  'inputTextTokens',
  'inputVideoTokens',
  'inputToolTokens',
  'inputWriteCacheTokens',
  'latency',
  'outputAudioTokens',
  'outputImageTokens',
  'outputReasoningTokens',
  'outputTextTokens',
  // Nested canonical shape — see splitMetadata
  'performance',
  'rejectedPredictionTokens',
  'totalInputTokens',
  'totalOutputTokens',
  'totalTokens',
  'tps',
  'ttft',
  'usage',
]);

/**
 * Whether a message was authored by the group's supervisor agent.
 * Reads the canonical `metadata.orchestrationRole` snapshot, falling back to the
 * deprecated boolean `metadata.isSupervisor` for messages written before the
 * field existed.
 */
export const isSupervisorMessage = (message: Message | undefined): boolean =>
  message?.metadata?.orchestrationRole === 'supervisor' || !!message?.metadata?.isSupervisor;

export const isCompareMode = (message: Message): boolean =>
  (message.metadata as any)?.compare === true;

/** Check if message has agentCouncil mode in metadata (broadcast multi-agent turn). */
export const isAgentCouncilMode = (message: Message): boolean =>
  (message.metadata as any)?.agentCouncil === true;

export const runFlatListWork = (root: FlatListWork): void => {
  const stack: FlatListWork[] = [root];
  let pendingError: { error: unknown } | undefined;

  while (stack.length > 0) {
    const current = stack.at(-1)!;
    let step: IteratorResult<FlatListWork, void>;
    try {
      // Rethrow a finished sub-walk's error inside its caller so the caller's
      // `finally` blocks run exactly as they would around a direct call.
      step = pendingError ? current.throw(pendingError.error) : current.next();
      pendingError = undefined;
    } catch (error) {
      stack.pop();
      if (stack.length === 0) throw error;
      pendingError = { error };
      continue;
    }

    if (step.done) stack.pop();
    else stack.push(step.value);
  }
};

/**
 * Children of `parentId` that belong to the flat list's thread scope.
 *
 * Threaded messages live outside the main chain, and `buildIdTree` already drops them from
 * the context tree. The flat list applies the same rule so unfiltered walks do not emit
 * background thread heads in the middle of the main transcript.
 */
export const childIdsInScope = (ctx: FlatListContext, parentId: string | null): string[] => {
  const childIds = ctx.childrenMap.get(parentId) ?? [];
  if (ctx.threadScope === undefined) return childIds;

  return childIds.filter((childId) =>
    isInThreadScope(ctx.messageMap.get(childId), ctx.threadScope),
  );
};

/**
 * Council members under a broadcast tool message are its non-tool children
 * (excluding server-runtime barrier anchors with `role: 'tool'`).
 */
export const councilMemberChildIds = (ctx: FlatListContext, childIds: string[]): string[] =>
  childIds.filter((id) => ctx.messageMap.get(id)?.role !== 'tool');

export const extractOtherMetadata = (metadata: Message['metadata']): Record<string, any> => {
  const otherMetadata: Record<string, any> = {};
  if (!metadata) return otherMetadata;

  for (const [key, value] of Object.entries(metadata)) {
    if (!USAGE_PERFORMANCE_METADATA_KEYS.has(key)) {
      otherMetadata[key] = value;
    }
  }
  return otherMetadata;
};
