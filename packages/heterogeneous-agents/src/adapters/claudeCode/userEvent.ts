import { imagePlaceholder } from '../../imageEcho';
import type {
  HeterogeneousAgentEvent,
  HeterogeneousToolResultImage,
  SubagentEventContext,
  ToolCallPayload,
  ToolResultData,
} from '../../types';
import type { ClaudeCodeBackgroundTasks } from '../claudeCodeBackgroundTasks';
import type { ClaudeCodeTaskSignals } from '../claudeCodeTaskSignals';
import type { ClaudeCodeTodoTracker } from './taskTodos';
import { buildToolEndData, type MakeEventFn } from './tools';
import { CC_WEB_SEARCH_TOOL_NAME, synthesizeWebSearchPluginState } from './webSearch';

export interface UserEventContext {
  backgroundTasks: ClaudeCodeBackgroundTasks;
  enableClaudeTaskState: boolean;
  makeEvent: MakeEventFn;
  markUnhandledUserInput: () => void;
  pendingToolCalls: Set<string>;
  taskSignals: ClaudeCodeTaskSignals;
  todoTracker: ClaudeCodeTodoTracker;
  toolPayloadById: Map<string, ToolCallPayload>;
}

const extractToolResultContentAndImages = (
  rawContent: unknown,
): { images: HeterogeneousToolResultImage[]; resultContent: string } => {
  const images: HeterogeneousToolResultImage[] = [];

  if (typeof rawContent === 'string') {
    return { images, resultContent: rawContent };
  }

  if (!Array.isArray(rawContent)) {
    return { images, resultContent: JSON.stringify(rawContent || '') };
  }

  const resultContent = rawContent
    .map((c: any) => {
      if (c?.type === 'tool_reference' && c.tool_name) return c.tool_name;
      if (c?.type === 'image') {
        const mediaType = c.source?.media_type || 'image';
        if (c.source?.type === 'base64' && typeof c.source.data === 'string') {
          images.push({ data: c.source.data, mediaType });
        }
        return imagePlaceholder(mediaType);
      }
      return c.text || c.content || '';
    })
    .filter(Boolean)
    .join('\n');

  return { images, resultContent };
};

/**
 * Handle `type: 'user'` events containing tool_result blocks or replayed user messages.
 */
export function handleUserEvent(ctx: UserEventContext, raw: any): HeterogeneousAgentEvent[] {
  if (raw.isReplay && !raw.parent_tool_use_id) {
    ctx.markUnhandledUserInput();
    if (typeof raw.uuid !== 'string' || !raw.uuid) return [];
    return [ctx.makeEvent('step_complete', { phase: 'user_message', uuid: raw.uuid })];
  }

  const content = raw.message?.content;
  if (!Array.isArray(content)) return [];

  const toolResultCount = content.filter((block) => block?.type === 'tool_result').length;
  const structuredToolUseResult = toolResultCount === 1 ? raw.tool_use_result : undefined;

  const subagentCtx: SubagentEventContext | undefined = raw.parent_tool_use_id
    ? { parentToolCallId: raw.parent_tool_use_id }
    : undefined;

  const events: HeterogeneousAgentEvent[] = [];

  for (const block of content) {
    if (block.type !== 'tool_result') continue;
    const toolCallId: string | undefined = block.tool_use_id;
    if (!toolCallId) continue;

    if (!subagentCtx) {
      ctx.markUnhandledUserInput();
      ctx.taskSignals.noteToolResult(toolCallId);
    }

    const { images, resultContent } = extractToolResultContentAndImages(block.content);

    const todoWritePluginState = ctx.todoTracker.drainTodoWritePluginState(
      toolCallId,
      !!block.is_error,
    );

    const taskPluginState =
      ctx.enableClaudeTaskState && subagentCtx === undefined
        ? ctx.todoTracker.applyTaskToolResult(toolCallId, !!block.is_error, resultContent)
        : undefined;

    const webSearchPluginState =
      !block.is_error && ctx.toolPayloadById.get(toolCallId)?.apiName === CC_WEB_SEARCH_TOOL_NAME
        ? synthesizeWebSearchPluginState(structuredToolUseResult)
        : undefined;

    let pluginState: Record<string, any> | undefined;
    for (const state of [todoWritePluginState, taskPluginState, webSearchPluginState]) {
      if (state) pluginState = { ...pluginState, ...state };
    }
    if (images.length > 0) {
      pluginState = { ...pluginState, images };
    }

    events.push(
      ctx.makeEvent('tool_result', {
        content: resultContent,
        isError: !!block.is_error,
        pluginState,
        subagent: subagentCtx,
        toolCallId,
      } satisfies ToolResultData),
    );
    events.push(...ctx.backgroundTasks.onToolResult(toolCallId, resultContent));

    if (ctx.pendingToolCalls.has(toolCallId)) {
      ctx.pendingToolCalls.delete(toolCallId);
      events.push(
        ctx.makeEvent(
          'tool_end',
          buildToolEndData(ctx.toolPayloadById, toolCallId, !block.is_error, {
            content: resultContent,
            state: pluginState,
            subagent: subagentCtx,
          }),
        ),
      );
    }
  }

  return events;
}
