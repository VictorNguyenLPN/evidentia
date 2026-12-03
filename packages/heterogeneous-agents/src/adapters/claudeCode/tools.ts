import type {
  HeterogeneousAgentEvent,
  StreamChunkData,
  SubagentEventContext,
  ToolCallPayload,
} from '../../types';
import { CC_SYNTHETIC_API_ERROR_PATTERN } from './errors';
import {
  ASK_USER_API_NAME,
  ASK_USER_MCP_TOOL_NAME,
  type ClaudeCompatibleAdapterProfile,
} from './profile';
import type { ClaudeCodeTodoTracker } from './taskTodos';

export type MakeEventFn = (
  type: HeterogeneousAgentEvent['type'],
  data: any,
) => HeterogeneousAgentEvent;
export type MakeChunkEventFn = (data: StreamChunkData) => HeterogeneousAgentEvent;

export interface ParsedAssistantBlocks {
  newToolCalls: ToolCallPayload[];
  reasoningParts: string[];
  textParts: string[];
}

export interface AssistantBlockParserOptions {
  enableClaudeTaskState: boolean;
  isSubagent: boolean;
  mainToolInputsById?: Map<string, Record<string, any>>;
  mainToolNamesById?: Map<string, string>;
  onApiErrorText: (trimmedText: string) => void;
  pendingToolCalls: Set<string>;
  profileAgentType: ClaudeCompatibleAdapterProfile['agentType'];
  todoTracker: ClaudeCodeTodoTracker;
  toolPayloadById: Map<string, ToolCallPayload>;
}

/**
 * Parse content blocks (`text`, `thinking`, `tool_use`) from a Claude Code `assistant` event
 * and update per-call tracking caches for both main-agent and subagent streams.
 */
export function parseAssistantBlocks(
  content: unknown[],
  opts: AssistantBlockParserOptions,
): ParsedAssistantBlocks {
  const textParts: string[] = [];
  const reasoningParts: string[] = [];
  const newToolCalls: ToolCallPayload[] = [];

  for (const rawBlock of content) {
    const block = rawBlock as Record<string, any>;
    switch (block?.type) {
      case 'text': {
        if (block.text) {
          textParts.push(block.text);
          const trimmed = block.text.trim();
          if (CC_SYNTHETIC_API_ERROR_PATTERN.test(trimmed)) opts.onApiErrorText(trimmed);
        }
        break;
      }
      case 'thinking': {
        if (block.thinking) reasoningParts.push(block.thinking);
        break;
      }
      case 'tool_use': {
        const apiName = block.name === ASK_USER_MCP_TOOL_NAME ? ASK_USER_API_NAME : block.name;
        const toolPayload: ToolCallPayload = {
          apiName,
          arguments: JSON.stringify(block.input || {}),
          id: block.id,
          identifier: opts.profileAgentType,
          type: 'default',
        };
        newToolCalls.push(toolPayload);
        opts.pendingToolCalls.add(block.id);
        opts.toolPayloadById.set(block.id, toolPayload);

        if (!opts.isSubagent) {
          if (block.input) opts.mainToolInputsById?.set(block.id, block.input);
          if (block.name) opts.mainToolNamesById?.set(block.id, block.name);
        }

        if (opts.enableClaudeTaskState && block.name) {
          opts.todoTracker.cacheToolUse(block.name, block.id, block.input, opts.isSubagent);
        }
        break;
      }
    }
  }

  return { newToolCalls, reasoningParts, textParts };
}

/**
 * Accumulate new tool_use blocks for a message.id and emit the cumulative `tools_calling`
 * chunk plus `tool_start` events for newly seen tool call ids.
 */
export function emitToolChunk(params: {
  makeChunkEvent: MakeChunkEventFn;
  makeEvent: MakeEventFn;
  messageId: string | undefined;
  newToolCalls: ToolCallPayload[];
  subagentCtx?: SubagentEventContext;
  toolCallsByMessageId: Map<string, ToolCallPayload[]>;
}): HeterogeneousAgentEvent[] {
  const { makeChunkEvent, makeEvent, messageId, newToolCalls, subagentCtx, toolCallsByMessageId } =
    params;
  if (newToolCalls.length === 0) return [];

  const msgKey = messageId ?? '';
  const existing = toolCallsByMessageId.get(msgKey) ?? [];
  const existingIds = new Set(existing.map((t) => t.id));
  const freshTools = newToolCalls.filter((t) => !existingIds.has(t.id));
  const cumulative = [...existing, ...freshTools];
  toolCallsByMessageId.set(msgKey, cumulative);

  const chunkData: StreamChunkData = {
    chunkType: 'tools_calling',
    toolsCalling: cumulative,
  };
  if (subagentCtx) chunkData.subagent = subagentCtx;

  const events: HeterogeneousAgentEvent[] = [makeChunkEvent(chunkData)];
  for (const t of freshTools) {
    const startData: Record<string, any> = { toolCalling: t };
    if (subagentCtx) startData.subagent = subagentCtx;
    events.push(makeEvent('tool_start', startData));
  }
  return events;
}

/**
 * Build `tool_end` event data aligned with the server/gateway shape.
 */
export function buildToolEndData(
  toolPayloadById: Map<string, ToolCallPayload>,
  toolCallId: string,
  isSuccess: boolean,
  opts?: { content?: string; state?: unknown; subagent?: SubagentEventContext },
): Record<string, any> {
  const data: Record<string, any> = { isSuccess, toolCallId };
  if (opts?.subagent) data.subagent = opts.subagent;

  const toolCalling = toolPayloadById.get(toolCallId);
  if (toolCalling) data.payload = { toolCalling };

  data.result = {
    content: opts?.content ?? '',
    success: isSuccess,
    ...(opts?.state ? { state: opts.state } : {}),
  };
  return data;
}
