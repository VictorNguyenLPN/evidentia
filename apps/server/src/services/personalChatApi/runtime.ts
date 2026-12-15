import {
  AGENT_RUNTIME_ERROR_SET,
  AgentRuntimeErrorType,
  ModelRuntime,
} from '@lobechat/model-runtime';
import { type ChatTopicMetadata, RequestTrigger } from '@lobechat/types';
import { TRPCError } from '@trpc/server';

import {
  PERSONAL_CHAT_ENDPOINTS,
  type PersonalChatProvider,
  type PersonalTaskRole,
} from '@/const/personalChatApi';
import type { LobeChatDatabase } from '@/database/types';

import { PersonalChatApi } from '.';
import { isBuiltinPersonalModel } from './catalog';

const safeProviderError = (cause: unknown) => {
  const data = cause as { errorType?: unknown; type?: unknown } | undefined;
  const code = data?.errorType ?? data?.type;
  const errorType =
    typeof code === 'string' && AGENT_RUNTIME_ERROR_SET.has(code)
      ? code
      : AgentRuntimeErrorType.ProviderBizError;
  const message = 'Personal API request failed. Check your connection in Provider settings.';
  return { error: { message }, errorType, message };
};

const protectProviderResponse = (response: Response) => {
  if (!response.ok) throw safeProviderError(undefined);
  if (!response.body) return response;

  // ModelRuntime emits JSON in one data field per SSE event. Keep normal events
  // intact and replace vendor error data before it reaches the browser.
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const reader = response.body.getReader();
  let buffer = '';
  const body = new ReadableStream<Uint8Array>({
    cancel: () => reader.cancel().catch(() => undefined),
    async pull(controller) {
      try {
        while (true) {
          const boundary = buffer.indexOf('\n\n');
          if (boundary >= 0) {
            const event = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            // Error details for server consumers are sanitized in their callbacks below.
            const safeEvent = /^event: error$/m.test(event)
              ? `event: error\ndata: ${JSON.stringify(safeProviderError(undefined))}`
              : event;
            controller.enqueue(encoder.encode(`${safeEvent}\n\n`));
            return;
          }
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            return;
          }
          buffer += decoder.decode(value, { stream: true });
        }
      } catch (error) {
        controller.error(safeProviderError(error));
      }
    },
  });
  return new Response(body, { headers: response.headers, status: response.status });
};

const initProvider = (provider: PersonalChatProvider, apiKey: string) =>
  ModelRuntime.initializeWithProviderAsync(provider, {
    apiKey,
    baseURL: PERSONAL_CHAT_ENDPOINTS[provider],
    maxRetries: 0,
    timeout: 25_000,
  });

const apiModeFor = (enabled?: boolean) =>
  enabled === undefined ? undefined : enabled ? 'responses' : 'chatCompletion';

export const isPersonalFlashTopic = (topic: {
  metadata?: Pick<ChatTopicMetadata, 'bot' | 'cronJobId' | 'webhook'> | null;
  trigger?: string | null;
}) =>
  (!topic.trigger || topic.trigger === RequestTrigger.Chat) &&
  !topic.metadata?.bot &&
  !topic.metadata?.cronJobId &&
  !topic.metadata?.webhook;

export const resolvePersonalTaskModel = async (
  db: LobeChatDatabase,
  userId: string,
  role: PersonalTaskRole,
  workspaceId?: string | null,
) => (workspaceId ? null : new PersonalChatApi(db, userId).resolveTask(role));

export const runPersonalTask = async <T>(
  db: LobeChatDatabase,
  userId: string,
  role: PersonalTaskRole,
  model: { model: string; provider: string },
  invoke: (runtime: ModelRuntime) => Promise<T>,
  workspaceId?: string | null,
) => {
  if (workspaceId) throw new TRPCError({ code: 'FORBIDDEN', message: 'Personal space only.' });
  const { apiKey, provider } = await new PersonalChatApi(db, userId).getTaskConnectionForRoute(
    role,
    model.provider,
    model.model,
  );
  try {
    return await invoke(await initProvider(provider, apiKey));
  } catch (cause) {
    throw safeProviderError(cause);
  }
};

export const checkPersonalChatModel = async (
  settings: PersonalChatApi,
  provider: PersonalChatProvider,
  model: string,
) => {
  const connection = await settings.getCredentials(provider);
  if (
    !isBuiltinPersonalModel(provider, model) &&
    !connection.models.some(({ id }) => id === model)
  ) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Select a chat model from this provider.',
    });
  }
  try {
    const runtime = await initProvider(provider, connection.apiKey);
    const response = await runtime.chat(
      {
        apiMode: apiModeFor(connection.enableResponseApi),
        max_tokens: 32,
        messages: [{ content: 'Reply with OK.', role: 'user' }],
        model,
        stream: false,
      },
      { signal: AbortSignal.timeout(25_000) },
    );
    const body = await response.text();
    if (!response.ok || !body.trim() || /^event: error\s*$/m.test(body)) {
      throw new Error('The provider did not return a successful model response.');
    }
    return { ok: true };
  } catch {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: 'This model could not answer the connectivity check. Check your API key and model.',
    });
  }
};

export const initPersonalChatRuntime = async (
  db: LobeChatDatabase,
  userId: string,
  route: string,
  model: string,
  workspaceId?: string | null,
  role: 'llm' | 'flash' = 'llm',
) => {
  if (workspaceId) throw new TRPCError({ code: 'FORBIDDEN', message: 'Personal chat only.' });
  const settings = new PersonalChatApi(db, userId);
  const { apiKey, enableResponseApi, provider } =
    role === 'llm'
      ? await settings.getConnectionForRoute(route, model)
      : await settings.getTaskConnectionForRoute(role, route, model);
  const runtime = await initProvider(provider, apiKey).catch((error) => {
    throw safeProviderError(error);
  });
  return {
    async chat(payload, options) {
      try {
        const callback = options?.callback;
        return protectProviderResponse(
          await runtime.chat(
            { ...payload, apiMode: apiModeFor(enableResponseApi) },
            {
              ...options,
              diagnostics: undefined,
              ...(callback && {
                callback: {
                  ...callback,
                  onCompletion: (data) =>
                    callback.onCompletion?.({
                      ...data,
                      error: data.error ? safeProviderError(data.error) : undefined,
                    }),
                  onError: (error) => callback.onError?.(safeProviderError(error)),
                },
              }),
            },
          ),
        );
      } catch (error) {
        throw safeProviderError(error);
      }
    },
    handleChatStreamError: runtime.handleChatStreamError.bind(runtime),
  } satisfies Pick<ModelRuntime, 'chat' | 'handleChatStreamError'>;
};
