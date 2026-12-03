import type {
  HeterogeneousAgentEvent,
  SubagentEventContext,
  SubagentSpawnMetadata,
  ToolCallPayload,
  UsageData,
} from '../../types';
import type { ClaudeCompatibleAdapterProfile } from './profile';
import type { ClaudeCodeTodoTracker } from './taskTodos';
import {
  emitToolChunk,
  type MakeChunkEventFn,
  type MakeEventFn,
  parseAssistantBlocks,
} from './tools';

export interface SubagentAssistantContext {
  announcedSpawns: Set<string>;
  extractUsage: (raw: any) => UsageData | undefined;
  mainToolInputsById: Map<string, Record<string, any>>;
  makeChunkEvent: MakeChunkEventFn;
  makeEvent: MakeEventFn;
  onApiErrorText: (trimmedText: string) => void;
  pendingToolCalls: Set<string>;
  profile: ClaudeCompatibleAdapterProfile;
  todoTracker: ClaudeCodeTodoTracker;
  toolCallsByMessageId: Map<string, ToolCallPayload[]>;
  toolPayloadById: Map<string, ToolCallPayload>;
}

const buildSpawnMetadata = (
  mainToolInputsById: Map<string, Record<string, any>>,
  parentToolCallId: string,
): SubagentSpawnMetadata | undefined => {
  const args = mainToolInputsById.get(parentToolCallId);
  if (!args) return undefined;
  return {
    description: typeof args.description === 'string' ? args.description : undefined,
    prompt: typeof args.prompt === 'string' ? args.prompt : undefined,
    subagentType: typeof args.subagent_type === 'string' ? args.subagent_type : undefined,
  };
};

/**
 * Handle a subagent assistant event (tagged with `parent_tool_use_id`).
 */
export function handleSubagentAssistant(
  ctx: SubagentAssistantContext,
  raw: any,
  parentToolUseId: string,
): HeterogeneousAgentEvent[] {
  const content = raw.message?.content;
  if (!Array.isArray(content)) return [];

  const messageId: string | undefined = raw.message?.id;
  const baseCtx: SubagentEventContext = {
    parentToolCallId: parentToolUseId,
    subagentMessageId: messageId ?? '',
  };

  let pendingSpawnMetadata = ctx.announcedSpawns.has(parentToolUseId)
    ? undefined
    : buildSpawnMetadata(ctx.mainToolInputsById, parentToolUseId);
  const nextSubagentCtx = (): SubagentEventContext => {
    if (!pendingSpawnMetadata) return baseCtx;
    const nextCtx: SubagentEventContext = { ...baseCtx, spawnMetadata: pendingSpawnMetadata };
    pendingSpawnMetadata = undefined;
    ctx.announcedSpawns.add(parentToolUseId);
    return nextCtx;
  };

  const { textParts, reasoningParts, newToolCalls } = parseAssistantBlocks(content, {
    enableClaudeTaskState: ctx.profile.enableClaudeTaskState,
    isSubagent: true,
    onApiErrorText: ctx.onApiErrorText,
    pendingToolCalls: ctx.pendingToolCalls,
    profileAgentType: ctx.profile.agentType,
    todoTracker: ctx.todoTracker,
    toolPayloadById: ctx.toolPayloadById,
  });

  const events: HeterogeneousAgentEvent[] = [];

  if (reasoningParts.length > 0) {
    events.push(
      ctx.makeChunkEvent({
        chunkType: 'reasoning',
        reasoning: reasoningParts.join(''),
        subagent: nextSubagentCtx(),
      }),
    );
  }
  if (textParts.length > 0) {
    events.push(
      ctx.makeChunkEvent({
        chunkType: 'text',
        content: textParts.join(''),
        subagent: nextSubagentCtx(),
      }),
    );
  }

  events.push(
    ...emitToolChunk({
      makeChunkEvent: ctx.makeChunkEvent,
      makeEvent: ctx.makeEvent,
      messageId,
      newToolCalls,
      subagentCtx: newToolCalls.length > 0 ? nextSubagentCtx() : baseCtx,
      toolCallsByMessageId: ctx.toolCallsByMessageId,
    }),
  );

  const usage = ctx.extractUsage(raw.message?.usage);
  if (usage) {
    events.push(
      ctx.makeEvent('step_complete', {
        model: raw.message?.model,
        phase: 'turn_metadata',
        provider: ctx.profile.agentType,
        subagent: baseCtx,
        usage,
      }),
    );
  }

  return events;
}
