import { REQUEST_TOPIC_ID_HEADER, REQUEST_TRIGGER_HEADER } from '@lobechat/const';
import { type ChatCompletionErrorPayload } from '@lobechat/model-runtime';
import { AGENT_RUNTIME_ERROR_SET, awaitFirstResponseChunk } from '@lobechat/model-runtime';
import { ChatErrorType, RequestTrigger } from '@lobechat/types';

import { checkAuth } from '@/app/(backend)/middleware/auth';
import { isPersonalChatRoute } from '@/const/personalChatApi';
import { LOBE_CHAT_OIDC_AUTH_HEADER } from '@/envs/auth';
import { initModelRuntimeForRequest } from '@/server/modules/AgentRuntime/llmRelay/oneShot';
import { runRouteWithLlmRelayRequest } from '@/server/modules/AgentRuntime/llmRelay/requestScope';
import { createTraceOptions } from '@/server/modules/ModelRuntime';
import { initPersonalChatRuntime } from '@/server/services/personalChatApi/runtime';
import { type ChatStreamPayload } from '@/types/openai/chat';
import { createErrorResponse } from '@/utils/errorResponse';
import { getTracePayload } from '@/utils/trace';

import { resolveValidWorkspaceIdFromRequest, WORKSPACE_ID_HEADER } from '../../_utils/workspace';

// If user don't use fluid compute, will build  failed
// this enforce user to enable fluid compute
export const maxDuration = 300;

export const POST = checkAuth(async (req: Request, { params, userId, serverDB }) => {
  const provider = (await params)!.provider!;

  try {
    if (isPersonalChatRoute(provider)) {
      const trigger = req.headers.get(REQUEST_TRIGGER_HEADER);
      if (
        req.headers.has(WORKSPACE_ID_HEADER) ||
        req.headers.has(LOBE_CHAT_OIDC_AUTH_HEADER) ||
        trigger !== RequestTrigger.Chat
      ) {
        return createErrorResponse(ChatErrorType.Forbidden, { provider });
      }
      const data = (await req.json()) as ChatStreamPayload;
      const runtime = await initPersonalChatRuntime(serverDB, userId, provider, data.model);
      return await awaitFirstResponseChunk(
        await runtime.chat(data, { signal: req.signal, user: userId }),
      );
    }
    const workspaceId = await resolveValidWorkspaceIdFromRequest({ req, serverDB, userId });

    // A provider only the user's device reaches is relayed back to the
    // requesting tab (one-shot relay); the channel stays open while the
    // response streams.
    return await runRouteWithLlmRelayRequest(req, userId, async () => {
      // ============  1. init chat model   ============ //
      const modelRuntime = await initModelRuntimeForRequest(serverDB, userId, provider, {
        workspaceId,
      });

      // ============  2. create chat completion   ============ //

      const data = (await req.json()) as ChatStreamPayload;

      const tracePayload = getTracePayload(req);

      let traceOptions = {};
      // If user enable trace
      if (tracePayload?.enabled) {
        traceOptions = createTraceOptions(data, { provider, trace: tracePayload });
      }

      const response = await modelRuntime.chat(data, {
        user: userId,
        ...traceOptions,
        metadata: { topicId: req.headers.get(REQUEST_TOPIC_ID_HEADER) ?? undefined },
        signal: req.signal,
      });

      // A routed chat can fail before its first byte (e.g. an empty completion); surface that
      // as the structured error below instead of the framework's 500 page.
      return await awaitFirstResponseChunk(response);
    });
  } catch (e) {
    const {
      errorType = ChatErrorType.InternalServerError,
      error: errorContent,
      ...res
    } = e as ChatCompletionErrorPayload;

    const error = errorContent || e;
    if (isPersonalChatRoute(provider)) {
      return createErrorResponse(errorType, {
        error: {
          message: 'Personal API request failed. Check your connection in Provider settings.',
        },
        provider,
      });
    }

    // track the error at server side
    if (AGENT_RUNTIME_ERROR_SET.has(errorType as string)) {
      console.warn(`Route: [${provider}] ${errorType}:`, error);
    } else {
      console.error(`Route: [${provider}] ${errorType}:`, error);
    }

    return createErrorResponse(errorType, { error, ...res, provider });
  }
});
