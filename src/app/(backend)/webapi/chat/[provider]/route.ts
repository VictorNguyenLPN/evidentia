import { WebBrowsingManifest } from '@lobechat/builtin-tool-web-browsing';
import {
  MANAGED_PROVIDER_ID,
  REQUEST_AGENT_ID_HEADER,
  REQUEST_TOPIC_ID_HEADER,
  REQUEST_TRIGGER_HEADER,
} from '@lobechat/const';
import { ToolNameResolver } from '@lobechat/context-engine';
import { type ChatCompletionErrorPayload } from '@lobechat/model-runtime';
import { AGENT_RUNTIME_ERROR_SET, awaitFirstResponseChunk } from '@lobechat/model-runtime';
import {
  AgentRuntimeErrorType,
  ChatErrorType,
  type PublicLawSearch,
  RequestTrigger,
} from '@lobechat/types';
import { toRecord } from '@lobechat/utils/object';
import { formatSSEEvent } from '@lobechat/utils/server';

import { checkAuth } from '@/app/(backend)/middleware/auth';
import { initModelRuntimeForRequest } from '@/server/modules/AgentRuntime/llmRelay/oneShot';
import { runRouteWithLlmRelayRequest } from '@/server/modules/AgentRuntime/llmRelay/requestScope';
import { createTraceOptions } from '@/server/modules/ModelRuntime';
import {
  addPublicLawChatContext,
  resolvePublicLawChatContext,
} from '@/server/services/publicLaw/chatContext';
import { temporaryWebSearchScopePattern } from '@/server/services/publicLaw/webSearchConsent';
import { type ChatStreamPayload } from '@/types/openai/chat';
import { createErrorResponse } from '@/utils/errorResponse';
import { getTracePayload } from '@/utils/trace';

import { resolveValidWorkspaceIdFromRequest } from '../../_utils/workspace';

// If user don't use fluid compute, will build  failed
// this enforce user to enable fluid compute
export const maxDuration = 300;

const webSearchTool = new ToolNameResolver().generate(WebBrowsingManifest.identifier, 'search');

const attachPublicLawSearch = (response: Response, publicLaw: PublicLawSearch) => {
  if (
    !response.ok ||
    !response.body ||
    !response.headers.get('content-type')?.includes('text/event-stream')
  )
    return response;

  const headers = new Headers(response.headers);
  headers.delete('content-length');
  const body = response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(formatSSEEvent({ data: { publicLaw }, event: 'grounding' })),
        );
      },
    }),
  );
  return new Response(body, { headers, status: response.status, statusText: response.statusText });
};

export const POST = checkAuth(async (req: Request, { userId, serverDB }) => {
  const provider = MANAGED_PROVIDER_ID;
  let publicLawSearch: PublicLawSearch | undefined;

  try {
    const workspaceId = await resolveValidWorkspaceIdFromRequest({ req, serverDB, userId });

    // Older provider-specific URLs also use the managed model catalog.
    return await runRouteWithLlmRelayRequest(req, userId, async () => {
      // ============  1. init chat model   ============ //
      const modelRuntime = await initModelRuntimeForRequest(serverDB, userId, provider, {
        workspaceId,
      });

      // ============  2. create chat completion   ============ //

      const { publicLawDialogue, temporaryWebSearchScope, ...data } =
        (await req.json()) as ChatStreamPayload & {
          publicLawDialogue?: unknown;
          temporaryWebSearchScope?: unknown;
        };
      const trigger = req.headers.get(REQUEST_TRIGGER_HEADER) ?? RequestTrigger.Chat;
      const hasWebTool =
        Array.isArray(data.tools) &&
        data.tools.some((tool) => tool?.function?.name === webSearchTool);
      const publicLaw =
        trigger === RequestTrigger.Chat &&
        Array.isArray(publicLawDialogue) &&
        Array.isArray(data.messages)
          ? await resolvePublicLawChatContext({
              agentId: req.headers.get(REQUEST_AGENT_ID_HEADER),
              db: serverDB,
              messages: publicLawDialogue,
              signal: req.signal,
              temporaryWebSearchScope:
                typeof temporaryWebSearchScope === 'string' &&
                temporaryWebSearchScopePattern.test(temporaryWebSearchScope)
                  ? temporaryWebSearchScope
                  : undefined,
              topicId: req.headers.get(REQUEST_TOPIC_ID_HEADER) ?? undefined,
              userId,
              webSearchAvailable: hasWebTool || data.enabledSearch === true,
              workspaceId,
            })
          : undefined;
      publicLawSearch = publicLaw?.search;

      const tracePayload = getTracePayload(req);

      let traceOptions = {};
      // If user enable trace
      if (tracePayload?.enabled) {
        traceOptions = createTraceOptions(data, { provider, trace: tracePayload });
      }

      const payload = {
        ...data,
        ...(publicLaw?.context && {
          messages: addPublicLawChatContext(data.messages, publicLaw.context),
        }),
        ...(publicLaw?.search.attachmentAssessment &&
          !publicLaw.search.webDecision?.selected && {
            tools: data.tools?.filter((tool) => tool.function?.name !== webSearchTool),
          }),
        ...(data.enabledSearch &&
          (publicLaw?.search.webActivity || publicLaw?.search.webDecision?.selected === false) && {
            enabledSearch: false,
          }),
      };
      const response = await modelRuntime.chat(payload, {
        user: userId,
        ...traceOptions,
        metadata: {
          topicId: req.headers.get(REQUEST_TOPIC_ID_HEADER) ?? undefined,
          trigger,
        },
        signal: req.signal,
      });

      // A routed chat can fail before its first byte (e.g. an empty completion); surface that
      // as the structured error below instead of the framework's 500 page.
      const stream = await awaitFirstResponseChunk(response);
      return publicLaw ? attachPublicLawSearch(stream, publicLaw.search) : stream;
    });
  } catch (e) {
    const {
      errorType = ChatErrorType.InternalServerError,
      error: errorContent,
      ...res
    } = e as ChatCompletionErrorPayload;

    const error = errorContent || e;
    const publicLaw = publicLawSearch;
    const cause = toRecord(toRecord(error)?.cause);
    const display = toRecord(cause?.body) ?? toRecord(res.body) ?? res;
    if (
      errorType === AgentRuntimeErrorType.ProviderContentPolicyViolation &&
      (display.provider === 'google' || res.provider === 'google') &&
      toRecord(display.context)?.finishReason === 'RECITATION'
    ) {
      return createErrorResponse(errorType, {
        context: { finishReason: 'RECITATION' },
        provider: 'google',
        ...(publicLaw && { publicLaw }),
      });
    }
    // track the error at server side
    if (AGENT_RUNTIME_ERROR_SET.has(errorType as string)) {
      console.warn(`Route: [${provider}] ${errorType}:`, error);
    } else {
      console.error(`Route: [${provider}] ${errorType}:`, error);
    }

    return createErrorResponse(errorType, {
      error,
      ...res,
      provider,
      ...(publicLaw && { publicLaw }),
    });
  }
});
