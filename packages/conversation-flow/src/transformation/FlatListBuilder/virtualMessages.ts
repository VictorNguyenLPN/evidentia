import type { Message, MessageGroupMetadata } from '../../types';
import { toTime } from '../../utils/timestamp';
import { createAssistantGroupMessage } from './assistantGroup';
import type { FlatListContext } from './types';
import { councilMemberChildIds, isAgentCouncilMode } from './utils';

/** Create compare virtual message (for group-based compare). */
export const createCompareMessage = (group: MessageGroupMetadata, members: Message[]): Message => {
  const activeColumnId = members.find((msg) => (msg.metadata as any)?.activeColumn === true)?.id;
  const columns: Message[][] = members.map((msg) => [msg]);

  return {
    activeColumnId,
    columns: columns as any,
    content: '',
    createdAt: Math.min(...members.map((m) => toTime(m.createdAt))),
    extra: {
      groupMode: group.mode,
      parentMessageId: group.parentMessageId,
    },
    id: group.id,
    role: 'compare' as any,
    updatedAt: Math.max(...members.map((m) => m.updatedAt)),
  } as Message;
};

/** Create compare virtual message from child IDs with AssistantGroup support. */
export const createCompareMessageFromChildIds = (
  ctx: FlatListContext,
  parentMessage: Message,
  childIds: string[],
  allMessages: Message[],
  processedIds: Set<string>,
): Message => {
  const columns: Message[][] = [];
  const columnFirstIds: string[] = [];
  let activeColumnId: string | undefined;

  for (const childId of childIds) {
    const childMessage = ctx.messageMap.get(childId);
    if (!childMessage) continue;

    columnFirstIds.push(childId);

    if ((childMessage.metadata as any)?.activeColumn === true) {
      activeColumnId = childId;
    }

    if (childMessage.role === 'assistant' && childMessage.tools && childMessage.tools.length > 0) {
      const assistantChain: Message[] = [];
      const allToolMessages: Message[] = [];
      const columnProcessedIds = new Set<string>();

      ctx.messageCollector.collectAssistantChain(
        childMessage,
        allMessages,
        assistantChain,
        allToolMessages,
        columnProcessedIds,
      );

      const groupMessage = createAssistantGroupMessage(
        ctx,
        assistantChain[0],
        assistantChain,
        allToolMessages,
      );

      columns.push([groupMessage]);

      assistantChain.forEach((m) => processedIds.add(m.id));
      allToolMessages.forEach((m) => processedIds.add(m.id));
    } else {
      columns.push([childMessage]);
      processedIds.add(childId);
    }
  }

  const columnIdsStr = columnFirstIds.join('-');
  const compareId = `compare-${parentMessage.id}-${columnIdsStr}`;
  const firstColumnMessages = childIds.map((id) => ctx.messageMap.get(id)).filter(Boolean);
  const createdAt =
    firstColumnMessages.length > 0
      ? Math.min(...firstColumnMessages.map((m) => toTime(m!.createdAt)))
      : parentMessage.createdAt;
  const updatedAt =
    firstColumnMessages.length > 0
      ? Math.max(...firstColumnMessages.map((m) => m!.updatedAt))
      : parentMessage.updatedAt;

  return {
    activeColumnId,
    columns: columns as any,
    content: '',
    createdAt,
    extra: {
      parentMessageId: parentMessage.id,
    },
    id: compareId,
    role: 'compare' as any,
    updatedAt,
  } as Message;
};

/** Create agentCouncil virtual message from child IDs with AssistantGroup support. */
export const createAgentCouncilMessageFromChildIds = (
  ctx: FlatListContext,
  parentMessage: Message,
  childIds: string[],
  allMessages: Message[],
  processedIds: Set<string>,
): Message => {
  const members: Message[] = [];
  const memberIds: string[] = [];

  // Council members are the non-tool children; server-runtime barrier anchors
  // (role: 'tool') stay hidden so they do not surface as orphan tool messages.
  const memberChildIds = councilMemberChildIds(ctx, childIds);
  for (const childId of childIds) {
    if (!memberChildIds.includes(childId)) processedIds.add(childId);
  }

  for (const childId of memberChildIds) {
    const childMessage = ctx.messageMap.get(childId);
    if (!childMessage) continue;

    memberIds.push(childId);

    if (childMessage.role === 'assistant' && childMessage.tools && childMessage.tools.length > 0) {
      const assistantChain: Message[] = [];
      const allToolMessages: Message[] = [];
      const memberProcessedIds = new Set<string>();

      ctx.messageCollector.collectAssistantChain(
        childMessage,
        allMessages,
        assistantChain,
        allToolMessages,
        memberProcessedIds,
      );

      const groupMessage = createAssistantGroupMessage(
        ctx,
        assistantChain[0],
        assistantChain,
        allToolMessages,
      );

      members.push(groupMessage);

      assistantChain.forEach((m) => processedIds.add(m.id));
      allToolMessages.forEach((m) => processedIds.add(m.id));
    } else {
      members.push(childMessage);
      processedIds.add(childId);
    }
  }

  const memberIdsStr = memberIds.join('-');
  const agentCouncilId = `agentCouncil-${parentMessage.id}-${memberIdsStr}`;
  const allMemberMessages = memberChildIds.map((id) => ctx.messageMap.get(id)).filter(Boolean);
  const createdAt =
    allMemberMessages.length > 0
      ? Math.min(...allMemberMessages.map((m) => toTime(m!.createdAt)))
      : parentMessage.createdAt;
  const updatedAt =
    allMemberMessages.length > 0
      ? Math.max(...allMemberMessages.map((m) => m!.updatedAt))
      : parentMessage.updatedAt;

  return {
    content: '',
    createdAt,
    extra: {
      parentMessageId: parentMessage.id,
    },
    id: agentCouncilId,
    // members is a flat array of messages (not nested arrays)
    members: members as any,
    role: 'agentCouncil' as any,
    updatedAt,
  } as Message;
};

/** Gather a broadcast turn's council members so they render inside the supervisor's assistant group. */
export const collectCouncilMembers = (
  ctx: FlatListContext,
  allToolMessages: Message[],
  allMessages: Message[],
  processedIds: Set<string>,
): { memberIds: string[]; members: Message[] } | undefined => {
  const councilTool = allToolMessages.find((tool) => isAgentCouncilMode(tool));
  if (!councilTool) return undefined;

  const supervisorId = councilTool.parentId;
  let memberIds = supervisorId
    ? councilMemberChildIds(ctx, ctx.childrenMap.get(supervisorId) ?? []).filter(
        (id) => !processedIds.has(id),
      )
    : [];
  if (memberIds.length <= 1) {
    memberIds = councilMemberChildIds(ctx, ctx.childrenMap.get(councilTool.id) ?? []).filter(
      (id) => !processedIds.has(id),
    );
  }
  if (memberIds.length <= 1) return undefined;

  const councilVirtual = createAgentCouncilMessageFromChildIds(
    ctx,
    councilTool,
    memberIds,
    allMessages,
    processedIds,
  );
  for (const anchorId of ctx.childrenMap.get(councilTool.id) ?? []) processedIds.add(anchorId);

  return { memberIds, members: (councilVirtual as { members?: Message[] }).members ?? [] };
};

/** Aggregate task children with the same parentId into a virtual `tasks` or `groupTasks` message. */
export const createTasksVirtualMessage = (
  role: 'groupTasks' | 'tasks',
  ctx: FlatListContext,
  parentMessage: Message,
  taskChildIds: string[],
  processedIds: Set<string>,
): Message => {
  const taskMessages: Message[] = [];

  for (const taskId of taskChildIds) {
    const taskMessage = ctx.messageMap.get(taskId);
    if (taskMessage) {
      taskMessages.push(taskMessage);
      processedIds.add(taskId);
    }
  }

  taskMessages.sort((a, b) => toTime(a.createdAt) - toTime(b.createdAt));

  const taskIdsStr = taskMessages.map((t) => t.id).join('-');
  const id = `${role}-${parentMessage.id}-${taskIdsStr}`;
  const createdAt =
    taskMessages.length > 0
      ? Math.min(...taskMessages.map((m) => toTime(m.createdAt)))
      : parentMessage.createdAt;
  const updatedAt =
    taskMessages.length > 0
      ? Math.max(...taskMessages.map((m) => m.updatedAt))
      : parentMessage.updatedAt;

  return {
    content: '',
    createdAt,
    extra: {
      parentMessageId: parentMessage.id,
    },
    id,
    role: role as any,
    tasks: taskMessages as any,
    updatedAt,
  } as Message;
};
