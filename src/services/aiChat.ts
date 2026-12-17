import { type SendMessageServerParams, type StructureOutputParams } from '@lobechat/types';
import { cleanObject } from '@lobechat/utils';
import { isTRPCClientError } from '@trpc/client';

import { lambdaClient, withLlmRelay } from '@/libs/trpc/client';
import { oneShotRelay } from '@/services/llmRelay';

export interface RecordTracingFeedbackParams {
  data?: Record<string, unknown>;
  score?: number;
  signal: 'positive' | 'negative' | 'neutral';
  source: string;
  tracingId: string;
}

class AiChatService {
  sendMessageInServer = async (
    params: SendMessageServerParams,
    abortController: AbortController,
  ) => {
    const input = cleanObject(params);
    const signal = abortController.signal;
    const options = {
      context: { showNotification: false },
      signal,
    };

    try {
      return await lambdaClient.aiChat.sendMessageInServer.mutate(input, options);
    } catch (error) {
      // Only a new topic with all three IDs can safely recover a lost response.
      if (
        signal.aborted ||
        !params.newTopic?.id ||
        !params.newUserMessage.id ||
        !params.newAssistantMessage.id ||
        !isTRPCClientError(error) ||
        error.shape ||
        !(error.cause instanceof TypeError)
      )
        throw error;

      return lambdaClient.aiChat.sendMessageInServer.mutate(input, options);
    }
  };

  /**
   * Structured output (topic / thread titles, input completion, supervisor
   * decisions, builder suggestions). A provider only this device reaches is
   * relayed back to this tab by the server (one-shot relay).
   */
  generateJSON = async (params: StructureOutputParams, abortController: AbortController) =>
    oneShotRelay.run(
      params.provider,
      (relay) =>
        lambdaClient.aiChat.outputJSON.mutate(params, {
          context: { showNotification: false, ...withLlmRelay(relay)?.context },
          signal: abortController?.signal,
        }),
      { signal: abortController?.signal },
    );

  recordTracingFeedback = async (params: RecordTracingFeedbackParams) => {
    return lambdaClient.llmGenerationTracing.recordFeedback.mutate(params, {
      context: { showNotification: false },
    });
  };
}

export const aiChatService = new AiChatService();
