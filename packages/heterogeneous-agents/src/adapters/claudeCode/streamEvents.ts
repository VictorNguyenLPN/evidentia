import type { HeterogeneousAgentEvent, UsageData } from '../../types';
import type { ClaudeCompatibleAdapterProfile } from './profile';
import type { MakeChunkEventFn, MakeEventFn } from './tools';

export interface RawTokenUsage {
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
  input_tokens?: number;
  output_tokens?: number;
}

/**
 * Convert a raw Anthropic-shape usage object into normalized `UsageData`.
 */
export function toUsageData(raw: RawTokenUsage | null | undefined): UsageData | undefined {
  if (!raw) return undefined;
  const inputCacheMissTokens = raw.input_tokens || 0;
  const inputCachedTokens = raw.cache_read_input_tokens || 0;
  const inputWriteCacheTokens = raw.cache_creation_input_tokens || 0;
  const totalInputTokens = inputCacheMissTokens + inputCachedTokens + inputWriteCacheTokens;
  const totalOutputTokens = raw.output_tokens || 0;
  if (totalInputTokens + totalOutputTokens === 0) return undefined;
  return {
    inputCacheMissTokens,
    inputCachedTokens: inputCachedTokens || undefined,
    inputWriteCacheTokens: inputWriteCacheTokens || undefined,
    totalInputTokens,
    totalOutputTokens,
    totalTokens: totalInputTokens + totalOutputTokens,
  };
}

export function getTrailingCompletion(
  messageId: string | undefined,
  fullContent: string,
  streamedByMessageId: Map<string, string>,
): string | undefined {
  if (!fullContent) return;
  if (!messageId) return fullContent;

  const streamed = streamedByMessageId.get(messageId);
  if (!streamed) return fullContent;
  if (fullContent === streamed) return;

  if (fullContent.startsWith(streamed)) {
    const suffix = fullContent.slice(streamed.length);
    return suffix || undefined;
  }
}

export function clearStreamedBuffers(
  messageId: string,
  modes: { text?: boolean; thinking?: boolean },
  streamedTextByMessageId: Map<string, string>,
  streamedThinkingByMessageId: Map<string, string>,
): void {
  if (modes.text) streamedTextByMessageId.delete(messageId);
  if (modes.thinking) streamedThinkingByMessageId.delete(messageId);
}

export interface StreamEventContext {
  extractUsage: (raw: RawTokenUsage | null | undefined) => UsageData | undefined;
  getCurrentStreamEventMessageId: () => string | undefined;
  getCurrentStreamEventModel: () => string | undefined;
  makeChunkEvent: MakeChunkEventFn;
  makeEvent: MakeEventFn;
  markSawStreamEvent: () => void;
  openMainMessage: (
    messageId: string | undefined,
    model: string | undefined,
  ) => HeterogeneousAgentEvent[];
  profileAgentType: ClaudeCompatibleAdapterProfile['agentType'];
  setCurrentStreamEventMessageId: (msgId: string | undefined) => void;
  setCurrentStreamEventModel: (model: string | undefined) => void;
  streamedTextByMessageId: Map<string, string>;
  streamedThinkingByMessageId: Map<string, string>;
}

/**
 * Handle `stream_event` wrapper emitted under `--include-partial-messages`.
 */
export function handleStreamEvent(ctx: StreamEventContext, raw: any): HeterogeneousAgentEvent[] {
  const event = raw?.event;
  if (!event) return [];

  ctx.markSawStreamEvent();

  switch (event.type) {
    case 'message_start': {
      const msgId: string | undefined = event.message?.id;
      ctx.setCurrentStreamEventMessageId(msgId);
      if (event.message?.model) ctx.setCurrentStreamEventModel(event.message.model);
      return ctx.openMainMessage(msgId, event.message?.model);
    }
    case 'content_block_delta': {
      const delta = event.delta;
      if (!delta) return [];
      const msgId = ctx.getCurrentStreamEventMessageId();
      if (delta.type === 'text_delta' && delta.text) {
        if (msgId) {
          ctx.streamedTextByMessageId.set(
            msgId,
            `${ctx.streamedTextByMessageId.get(msgId) ?? ''}${delta.text}`,
          );
        }
        return [ctx.makeChunkEvent({ chunkType: 'text', content: delta.text })];
      }
      if (delta.type === 'thinking_delta' && delta.thinking) {
        if (msgId) {
          ctx.streamedThinkingByMessageId.set(
            msgId,
            `${ctx.streamedThinkingByMessageId.get(msgId) ?? ''}${delta.thinking}`,
          );
        }
        return [ctx.makeChunkEvent({ chunkType: 'reasoning', reasoning: delta.thinking })];
      }
      return [];
    }
    case 'message_delta': {
      const usage = ctx.extractUsage(event.usage);
      if (!usage) return [];
      return [
        ctx.makeEvent('step_complete', {
          model: ctx.getCurrentStreamEventModel(),
          phase: 'turn_metadata',
          provider: ctx.profileAgentType,
          usage,
        }),
      ];
    }
    default: {
      return [];
    }
  }
}
