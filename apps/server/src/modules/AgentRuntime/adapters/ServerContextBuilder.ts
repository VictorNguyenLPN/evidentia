import type {
  ContextBuilder,
  ContextBuildInput,
  ContextBuildOutput,
} from '@lobechat/agent-runtime';
import { tryCountRequestPayloadTokens } from '@lobechat/context-engine';

import { addPublicLawChatContext } from '@/server/services/publicLaw/chatContext';

import type { RuntimeExecutorContext } from '../context';
import { buildServerCallLlmContext } from './serverCallLlmContextBuilder';
import { resolveServerCallLlmTooling } from './serverCallLlmTooling';

export class ServerContextBuilder implements ContextBuilder {
  constructor(private readonly ctx: RuntimeExecutorContext) {}

  async build(input: ContextBuildInput): Promise<ContextBuildOutput> {
    const tooling = resolveServerCallLlmTooling(
      this.ctx,
      input.state,
      input.payload.allowedToolNames,
    );
    const result = await buildServerCallLlmContext({
      ctx: this.ctx,
      llmPayload: input.payload,
      model: input.model,
      provider: input.provider,
      state: input.state,
      tooling,
    });
    const publicLawContext = input.state.world?.publicLawContext;
    const messages = publicLawContext
      ? addPublicLawChatContext(result.processedMessages, publicLawContext)
      : result.processedMessages;

    return {
      // The attempt ships these messages and `resolved.tools` as-is.
      contextAccounting: tryCountRequestPayloadTokens({
        messages,
        tools: tooling.resolved.tools,
      }),
      messages,
      getToolActivationContext: result.getToolActivationContext,
      modelParameters: {
        ...result.resolvedExtendParams,
        ...(typeof result.stream === 'boolean' && { stream: result.stream }),
      },
      preserveThinking: result.preserveThinkingForPayload,
      replayAssistantReasoning: result.shouldReplayAssistantReasoning,
      resolvedTools: tooling.resolved,
    };
  }
}
