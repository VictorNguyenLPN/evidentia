import type { AssistantContentBlock, ChatToolPayloadWithResult } from '@lobechat/types';

import type { Message } from '../../types';
import type { FlatListContext, SignalCallbackBlock } from './types';
import { extractOtherMetadata, isSupervisorMessage } from './utils';

/**
 * Metadata that describes one step rather than the whole group: a finish
 * reason belongs to its own response block, and a wake-up's signal names the
 * task that woke that step. Hoisting either to the first block would show a
 * terminal notice or a task-completion notice beside the wrong step.
 */
const PER_BLOCK_METADATA_KEYS = new Set(['finishType', 'signal']);

/** Create assistant group virtual message from entire chain. */
export const createAssistantGroupMessage = (
  ctx: FlatListContext,
  firstAssistant: Message,
  assistantChain: Message[],
  allToolMessages: Message[],
  signalCallbackBlocks?: SignalCallbackBlock[],
  councilMembers?: Message[],
): Message => {
  const children: AssistantContentBlock[] = [];

  const toolMap = new Map<string, Message>();
  const toolMessagesById = new Map<string, Message>();
  // `${parentId}:${tool_call_id}` -> first result that assistant received
  const toolMapByCaller = new Map<string, Message>();
  allToolMessages.forEach((tm) => {
    toolMessagesById.set(tm.id, tm);
    if (tm.tool_call_id) {
      toolMap.set(tm.tool_call_id, tm);

      const callerKey = `${tm.parentId}:${tm.tool_call_id}`;
      if (tm.parentId && !toolMapByCaller.has(callerKey)) toolMapByCaller.set(callerKey, tm);
    }
  });
  const chainAssistantIds = new Set(assistantChain.map((assistant) => assistant.id));

  // `tool_call_id` is provider-supplied and not unique across a chain: Kimi
  // (via zeabur / nvidia / moonshot) stores `<tool>:0` on every step. Pair a
  // call with the result its own assistant produced first; the id-only map
  // is a fallback that must never hand one step another step's result.
  const findToolResult = (assistant: Message, toolCallId: string, resultMsgId?: string) => {
    const explicit = resultMsgId ? toolMessagesById.get(resultMsgId) : undefined;
    if (explicit) return explicit;

    const own = toolMapByCaller.get(`${assistant.id}:${toolCallId}`);
    if (own) return own;

    const fallback = toolMap.get(toolCallId);
    if (fallback?.parentId && chainAssistantIds.has(fallback.parentId)) return undefined;

    return fallback;
  };

  for (const assistant of assistantChain) {
    const toolsWithResults: ChatToolPayloadWithResult[] =
      assistant.tools?.map((tool) => {
        const toolMsg = findToolResult(assistant, tool.id, tool.result_msg_id);
        if (toolMsg) {
          const result: any = {
            content: toolMsg.content || '',
            id: toolMsg.id,
          };
          // A projected tool has an empty body and its real length here; the
          // completion checks read this instead of the body.
          if (typeof toolMsg.contentLength === 'number') {
            result.contentLength = toolMsg.contentLength;
          }
          if (toolMsg.error) result.error = toolMsg.error;
          if (toolMsg.pluginError) result.error = toolMsg.pluginError;
          if (toolMsg.pluginState) result.state = toolMsg.pluginState;

          const toolWithResult: ChatToolPayloadWithResult = {
            ...tool,
            intervention: toolMsg.pluginIntervention,
            result,
            result_msg_id: toolMsg.id,
          };

          return toolWithResult;
        }
        return tool;
      }) || [];

    // Prefer top-level usage/performance fields, fall back to metadata
    const { performance: metaPerformance, usage: metaUsage } = ctx.messageTransformer.splitMetadata(
      assistant.metadata,
    );
    const msgUsage = assistant.usage || metaUsage;
    const msgPerformance = assistant.performance || metaPerformance;
    const otherMetadata = extractOtherMetadata(assistant.metadata);

    const childBlock: AssistantContentBlock = {
      content: assistant.content || '',
      id: assistant.id,
    } as AssistantContentBlock;

    if (assistant.error) childBlock.error = assistant.error;
    if (assistant.fileList && assistant.fileList.length > 0)
      childBlock.fileList = assistant.fileList;
    if (assistant.imageList && assistant.imageList.length > 0)
      childBlock.imageList = assistant.imageList;
    if (msgPerformance) childBlock.performance = msgPerformance;
    if (assistant.reasoning) childBlock.reasoning = assistant.reasoning;
    if (toolsWithResults.length > 0) childBlock.tools = toolsWithResults;
    if (msgUsage) childBlock.usage = msgUsage;
    if (Object.keys(otherMetadata).length > 0) {
      childBlock.metadata = otherMetadata;
    }

    children.push(childBlock);
  }

  // Broadcast members render as one in-bubble AgentCouncil block (parallel
  // columns), placed after the supervisor's tool-use block.
  if (councilMembers && councilMembers.length > 1) {
    children.push({
      content: '',
      council: councilMembers as unknown as AssistantContentBlock['council'],
      id: `council-${firstAssistant.id}`,
    } as AssistantContentBlock);
  }

  const aggregated = ctx.messageTransformer.aggregateMetadata(children);

  const groupMetadata: Record<string, any> = {};
  children.forEach((child) => {
    if ((child as any).metadata) {
      Object.entries((child as any).metadata).forEach(([key, value]) => {
        if (!PER_BLOCK_METADATA_KEYS.has(key)) groupMetadata[key] = value;
      });
    }
  });

  if (Object.keys(groupMetadata).length > 0 && children.length > 0) {
    if (!(children[0] as any).metadata) {
      (children[0] as any).metadata = {};
    }
    Object.assign((children[0] as any).metadata, groupMetadata);

    // Keep each child's per-block metadata while collecting shared metadata on the first child.
    for (let i = 1; i < children.length; i++) {
      const ownMetadata = Object.fromEntries(
        Object.entries((children[i] as any).metadata ?? {}).filter(
          ([key, value]) => PER_BLOCK_METADATA_KEYS.has(key) && value !== undefined,
        ),
      );
      if (Object.keys(ownMetadata).length === 0) delete (children[i] as any).metadata;
      else (children[i] as any).metadata = ownMetadata;
    }
  }

  const isSupervisor = isSupervisorMessage(firstAssistant);
  const role = isSupervisor ? 'supervisor' : 'assistantGroup';

  const result: Message = {
    ...firstAssistant,
    children,
    content: '',
    role: role as any,
  };

  // Heterogeneous agents may only learn model/provider on the LAST step's assistant row.
  if (!result.model) {
    const withModel = assistantChain.findLast((assistant) => !!assistant.model);
    if (withModel) result.model = withModel.model;
  }
  if (!result.provider) {
    const withProvider = assistantChain.findLast((assistant) => !!assistant.provider);
    if (withProvider) result.provider = withProvider.provider;
  }

  delete result.imageList;
  delete result.metadata;
  delete result.reasoning;
  delete result.tools;

  if (aggregated.performance) result.performance = aggregated.performance;
  if (aggregated.usage) result.usage = aggregated.usage;

  if (Object.keys(groupMetadata).length > 0) {
    result.metadata = groupMetadata;
  }

  if (isSupervisor) {
    result.metadata = { ...result.metadata, isSupervisor: true, orchestrationRole: 'supervisor' };
  }

  if (signalCallbackBlocks && signalCallbackBlocks.length > 0) {
    result.signalCallbacks = signalCallbackBlocks.map((block) => ({
      callbacks: block.callbacks.map((m) => ({
        content: m.content ?? '',
        id: m.id,
        model: m.model ?? undefined,
        provider: m.provider ?? undefined,
        sequence: (m.metadata as { signal?: { sequence?: number } } | null | undefined)?.signal
          ?.sequence,
      })),
      sourceToolCallId: block.sourceToolCallId,
      sourceToolMessageId: block.sourceToolMessageId,
      sourceToolName: block.sourceToolName,
    }));
  }

  return result;
};

/** Create message with branch metadata for user or assistant branch groups. */
export const createMessageWithBranches = (
  message: Message,
  count: number,
  activeBranchIndex: number,
): Message =>
  ({
    ...message,
    branch: {
      activeBranchIndex,
      count,
    },
  }) as Message;

/** Create supervisor virtual message for content-only supervisor messages. */
export const createSupervisorContentMessage = (ctx: FlatListContext, message: Message): Message => {
  const { performance: metaPerformance, usage: metaUsage } = ctx.messageTransformer.splitMetadata(
    message.metadata,
  );
  const msgUsage = message.usage || metaUsage;
  const msgPerformance = message.performance || metaPerformance;
  const otherMetadata = extractOtherMetadata(message.metadata);

  const childBlock: any = {
    content: message.content || '',
    id: message.id,
  };

  if (message.error) childBlock.error = message.error;
  if (message.fileList && message.fileList.length > 0) childBlock.fileList = message.fileList;
  if (message.imageList && message.imageList.length > 0) childBlock.imageList = message.imageList;
  if (msgPerformance) childBlock.performance = msgPerformance;
  if (message.reasoning) childBlock.reasoning = message.reasoning;
  if (msgUsage) childBlock.usage = msgUsage;
  if (Object.keys(otherMetadata).length > 0) {
    childBlock.metadata = otherMetadata;
  }

  const result: Message = {
    ...message,
    children: [childBlock],
    content: '',
    role: 'supervisor' as any,
  };

  delete result.imageList;
  delete result.metadata;
  delete result.reasoning;
  delete result.tools;

  if (msgPerformance) result.performance = msgPerformance;
  if (msgUsage) result.usage = msgUsage;

  result.metadata = { isSupervisor: true, orchestrationRole: 'supervisor', ...otherMetadata };

  return result;
};
