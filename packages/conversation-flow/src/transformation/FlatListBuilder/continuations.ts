import type { Message } from '../../types';
import { toTime } from '../../utils/timestamp';
import { isToollessSignalTurn } from '../MessageCollector';
import type { FlatListContext, FlatListWalkFn, FlatListWork } from './types';
import { childIdsInScope, isAgentCouncilMode } from './utils';

const findNextUnprocessedChild = (
  ctx: FlatListContext,
  parentIds: string[],
  processedIds: Set<string>,
): { child: Message; parentId: string } | undefined =>
  parentIds
    .flatMap((parentId) =>
      childIdsInScope(ctx, parentId)
        .map((childId) => ctx.messageMap.get(childId))
        .filter((child): child is Message => !!child && !processedIds.has(child.id))
        .map((child) => ({ child, parentId })),
    )
    .sort((a, b) => toTime(a.child.createdAt) - toTime(b.child.createdAt))[0];

const shouldDrainParentContinuations = (
  ctx: FlatListContext,
  parentId: string,
  processedIds: Set<string>,
): boolean => {
  const parentMessage = ctx.messageMap.get(parentId);
  const children = childIdsInScope(ctx, parentId).filter((childId) => !processedIds.has(childId));
  if (!parentMessage || children.length <= 1) return false;

  if (isAgentCouncilMode(parentMessage)) return true;

  const taskChildren = children.filter((childId) => ctx.messageMap.get(childId)?.role === 'task');
  return taskChildren.length > 1;
};

function* buildFlatListRecursiveForChild(
  ctx: FlatListContext,
  walk: FlatListWalkFn,
  parentId: string,
  childId: string,
  flatList: Message[],
  processedIds: Set<string>,
  allMessages: Message[],
): FlatListWork {
  const childIds = ctx.childrenMap.get(parentId) ?? [];
  ctx.childrenMap.set(parentId, [childId]);

  try {
    yield walk(parentId, flatList, processedIds, allMessages);
  } finally {
    ctx.childrenMap.set(parentId, childIds);
  }
}

/**
 * Keep AssistantGroup draining in the same canonical branch space as the UI.
 * Inactive sibling continuations are marked processed so they stay hidden.
 */
const suppressInactiveExplicitContinuations = (
  ctx: FlatListContext,
  lastAssistant: Message,
  allToolMessages: Message[],
  processedIds: Set<string>,
): void => {
  const directChildIds = ctx.childrenMap.get(lastAssistant.id) ?? [];
  const metadataBranchIds = ctx.branchResolver.getMetadataBranchIds(directChildIds);
  const activeBranchIndex = (lastAssistant.metadata as any)?.activeBranchIndex;
  if (
    typeof activeBranchIndex !== 'number' ||
    activeBranchIndex < 0 ||
    activeBranchIndex > metadataBranchIds.length
  ) {
    return;
  }

  const activeBranchId = metadataBranchIds[activeBranchIndex];
  const tailToolIds = allToolMessages
    .filter((toolMessage) => toolMessage.parentId === lastAssistant.id)
    .map((toolMessage) => toolMessage.id);
  const continuationParentIds = [lastAssistant.id, ...tailToolIds];

  for (const parentId of continuationParentIds) {
    for (const childId of ctx.childrenMap.get(parentId) ?? []) {
      if (!processedIds.has(childId) && childId !== activeBranchId) {
        processedIds.add(childId);
      }
    }
  }
};

/** Render in-group member replies attached to intermediate supervisor assistants. */
function* continueGroupMemberReplies(
  ctx: FlatListContext,
  walk: FlatListWalkFn,
  assistantChain: Message[],
  flatList: Message[],
  processedIds: Set<string>,
  allMessages: Message[],
): FlatListWork {
  for (const assistant of assistantChain.slice(0, -1)) {
    const memberIds = childIdsInScope(ctx, assistant.id).filter((id) => {
      const message = ctx.messageMap.get(id);
      return (
        message?.role === 'assistant' &&
        message.metadata?.orchestrationRole === 'member' &&
        (!message.threadId || message.threadId === ctx.threadScope) &&
        !processedIds.has(id)
      );
    });

    for (const memberId of memberIds) {
      yield buildFlatListRecursiveForChild(
        ctx,
        walk,
        assistant.id,
        memberId,
        flatList,
        processedIds,
        allMessages,
      );
    }
  }
}

/** Recover user interruptions attached to an intermediate assistant inside a collapsed group. */
function* continueInterruptedAssistantGroup(
  ctx: FlatListContext,
  walk: FlatListWalkFn,
  assistantChain: Message[],
  flatList: Message[],
  processedIds: Set<string>,
  allMessages: Message[],
): FlatListWork {
  const tail = assistantChain.at(-1);
  if (!tail) return;

  for (const [index, assistant] of assistantChain.slice(0, -1).entries()) {
    const childIds = ctx.childrenMap.get(assistant.id) ?? [];
    const interruptions = ctx.messageCollector.collectGroupInterruptions(
      assistant,
      assistantChain[index + 1],
      tail,
      processedIds,
    );
    if (interruptions.length === 0) continue;

    const activeId = ctx.branchResolver.getActiveBranchIdFromMetadata(
      assistant,
      interruptions,
      ctx.childrenMap,
      ctx.branchResolver.getMetadataBranchIds(childIds),
    );
    // Explicit indices use all non-tool siblings, not only interruptions.
    if (activeId && interruptions.includes(activeId)) {
      yield buildFlatListRecursiveForChild(
        ctx,
        walk,
        assistant.id,
        activeId,
        flatList,
        processedIds,
        allMessages,
      );
    }
  }
}

export function* continueAfterAssistantGroup(
  ctx: FlatListContext,
  walk: FlatListWalkFn,
  assistantChain: Message[],
  allToolMessages: Message[],
  flatList: Message[],
  processedIds: Set<string>,
  allMessages: Message[],
): FlatListWork {
  // A text-only wake-up never hosts the run's next step, so a run ending on
  // one is continued from the step before it.
  const lastAssistant =
    assistantChain.findLast((assistant) => !isToollessSignalTurn(assistant)) ??
    assistantChain.at(-1);
  if (lastAssistant) {
    suppressInactiveExplicitContinuations(ctx, lastAssistant, allToolMessages, processedIds);
  }

  yield continueGroupMemberReplies(ctx, walk, assistantChain, flatList, processedIds, allMessages);

  const parentIds = [
    ...ctx.messageCollector.collectFollowUpHostIds(assistantChain, lastAssistant),
    ...allToolMessages.map((toolMessage) => toolMessage.id),
  ];

  while (true) {
    const nextContinuation = findNextUnprocessedChild(ctx, parentIds, processedIds);
    if (!nextContinuation) break;

    if (shouldDrainParentContinuations(ctx, nextContinuation.parentId, processedIds)) {
      yield walk(nextContinuation.parentId, flatList, processedIds, allMessages);
      continue;
    }

    yield buildFlatListRecursiveForChild(
      ctx,
      walk,
      nextContinuation.parentId,
      nextContinuation.child.id,
      flatList,
      processedIds,
      allMessages,
    );
  }

  yield continueInterruptedAssistantGroup(
    ctx,
    walk,
    assistantChain,
    flatList,
    processedIds,
    allMessages,
  );
}
