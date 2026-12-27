// @vitest-environment node
import {
  MANAGED_PROVIDER_ID,
  REQUEST_AGENT_ID_HEADER,
  REQUEST_TOPIC_ID_HEADER,
  REQUEST_TRIGGER_HEADER,
} from '@lobechat/const';
import { type LobeRuntimeAI } from '@lobechat/model-runtime';
import { AgentRuntimeErrorType, ModelEmptyError, ModelRuntime } from '@lobechat/model-runtime';
import { ChatErrorType, PublicLawSearchSchema, RequestTrigger } from '@lobechat/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { auth } from '@/auth';
import { initModelRuntimeFromDB } from '@/server/modules/ModelRuntime';
import { resolvePublicLawChatContext } from '@/server/services/publicLaw/chatContext';

import { POST } from './route';

vi.mock('@/app/(backend)/middleware/auth/utils', () => ({
  checkAuthMethod: vi.fn(),
}));

vi.mock('@/server/modules/ModelRuntime', () => ({
  initModelRuntimeFromDB: vi.fn(),
  createTraceOptions: vi.fn().mockReturnValue({}),
}));

vi.mock('@/server/services/publicLaw/chatContext', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  resolvePublicLawChatContext: vi.fn(),
}));

const resolveProviderRelay = vi.hoisted(() => vi.fn());
vi.mock('@/server/modules/AgentRuntime/llmRelay/resolveLlmExecutionSite', () => ({
  resolveProviderRelay,
}));
// A deployment that can relay (Agent Gateway + Redis); one that cannot keeps
// calling the provider from the server.
vi.mock('@/server/modules/Redis/agentRuntime', () => ({ getAgentRuntimeRedisClient: () => ({}) }));
vi.mock('@/server/modules/AgentRuntime/factory', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  createStreamEventManager: () => ({ openLlmRelayChannel: vi.fn(), sendLlmExecute: vi.fn() }),
}));

vi.mock('@/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn().mockResolvedValue(null),
    },
  },
}));

// 模拟请求和响应
let request: Request;
beforeEach(() => {
  request = new Request(new URL('https://test.com'), {
    method: 'POST',
    body: JSON.stringify({ model: 'test-model' }),
  });

  // Default: valid session
  vi.mocked(auth.api.getSession).mockResolvedValue({
    session: {} as any,
    user: { id: 'test-user-id' } as any,
  });
});

afterEach(() => {
  vi.clearAllMocks();
  resolveProviderRelay.mockResolvedValue(undefined);
});

describe('POST handler', () => {
  describe('init chat model', () => {
    it('routes a caller-supplied provider through the managed model catalog', async () => {
      const mockParams = Promise.resolve({ provider: 'test-provider' });

      const mockChatResponse = new Response(JSON.stringify({ success: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
      const mockRuntime: LobeRuntimeAI = {
        baseURL: 'abc',
        chat: vi.fn().mockResolvedValue(mockChatResponse),
      };

      vi.mocked(initModelRuntimeFromDB).mockResolvedValue(new ModelRuntime(mockRuntime));

      await POST(request as unknown as Request, { params: mockParams });

      expect(initModelRuntimeFromDB).toHaveBeenCalledWith(
        expect.anything(),
        'test-user-id',
        MANAGED_PROVIDER_ID,
        undefined,
      );
    });

    it('should return Unauthorized error when no session exists', async () => {
      vi.mocked(auth.api.getSession).mockResolvedValue(null);

      const mockParams = Promise.resolve({ provider: 'test-provider' });

      const response = await POST(request, { params: mockParams });

      expect(response.status).toBe(401);
    });
  });

  describe('chat', () => {
    it.each([
      { sources: [{ documentId: 'law-1', identity: '1/2025', title: 'Law 1' }], status: 'found' },
      { processingSteps: [{ kind: 'decision', status: 'found' }], status: 'skipped' },
      { processingSteps: [{ kind: 'dense', status: 'failed' }], status: 'failed' },
    ] as const)(
      'returns $status processing when Gemini stops before the first response chunk',
      async (trace) => {
        const messages = [{ content: 'Điều 123 quy định gì?', role: 'user' }];
        request = new Request('https://test.com', {
          body: JSON.stringify({ messages, model: 'test-model', publicLawDialogue: messages }),
          headers: { [REQUEST_AGENT_ID_HEADER]: 'inbox-agent' },
          method: 'POST',
        });
        const publicLaw = PublicLawSearchSchema.parse(trace);
        vi.mocked(resolvePublicLawChatContext).mockResolvedValueOnce({ search: publicLaw });
        const context = { finishReason: 'RECITATION' };
        const errorType = AgentRuntimeErrorType.ProviderContentPolicyViolation;
        const stop = {
          error: { cause: { body: { context, provider: 'google' }, type: errorType } },
          errorType,
          provider: 'google',
        };
        const chat = vi.fn().mockResolvedValue(
          new Response(new ReadableStream({ start: (controller) => controller.error(stop) }), {
            headers: { 'content-type': 'text/event-stream' },
          }),
        );
        vi.mocked(initModelRuntimeFromDB).mockResolvedValue(new ModelRuntime({ chat }));

        const response = await POST(request, { params: Promise.resolve({ provider: 'google' }) });

        expect(response.status).toBe(471);
        await expect(response.json()).resolves.toMatchObject({
          body: { context, provider: 'google', publicLaw },
          errorType,
        });
      },
    );

    it('turns off provider search when the Decision model skips web verification', async () => {
      const messages = [{ content: 'Translate this sentence.', role: 'user' }];
      request = new Request('https://test.com', {
        body: JSON.stringify({
          enabledSearch: true,
          messages,
          model: 'test-model',
          publicLawDialogue: messages,
        }),
        headers: { [REQUEST_AGENT_ID_HEADER]: 'inbox-agent' },
        method: 'POST',
      });
      const chat = vi.fn().mockResolvedValue(
        new Response('event: text\ndata: "reply"\n\n', {
          headers: { 'content-type': 'text/event-stream' },
        }),
      );
      vi.mocked(initModelRuntimeFromDB).mockResolvedValue(new ModelRuntime({ chat }));
      vi.mocked(resolvePublicLawChatContext).mockResolvedValueOnce({
        search: { status: 'skipped', webDecision: { selected: false } },
      });

      await POST(request, { params: Promise.resolve({ provider: 'test-provider' }) });

      expect(resolvePublicLawChatContext).toHaveBeenCalledWith(
        expect.objectContaining({ webSearchAvailable: true }),
      );
      expect(chat).toHaveBeenCalledWith(
        expect.objectContaining({ enabledSearch: false }),
        expect.anything(),
      );
    });

    it.each([RequestTrigger.Chat, RequestTrigger.FollowUp])(
      'injects evidence only for an interactive chat request and streams matching model text (%s)',
      async (trigger) => {
        const publicLawDialogue = [{ content: 'Điều 123 quy định gì?', role: 'user' }];
        const messages = [{ content: 'Prepared chat input', role: 'user' }];
        request = new Request('https://test.com', {
          body: JSON.stringify({ messages, model: 'test-model', publicLawDialogue }),
          headers: { [REQUEST_AGENT_ID_HEADER]: 'inbox-agent', [REQUEST_TRIGGER_HEADER]: trigger },
          method: 'POST',
        });
        const source = 'A person who commits the offense is subject to the applicable penalty.';
        const providerOutput = `event: text\ndata: ${JSON.stringify(source)}\n\n`;
        const chat = vi.fn().mockResolvedValue(
          new Response(providerOutput, {
            headers: { 'content-type': 'text/event-stream' },
          }),
        );
        vi.mocked(initModelRuntimeFromDB).mockResolvedValue(new ModelRuntime({ chat }));
        if (trigger === RequestTrigger.Chat)
          vi.mocked(resolvePublicLawChatContext).mockResolvedValueOnce({
            context: `Public source [1]: ${source}`,
            search: { status: 'found' },
          });

        const response = await POST(request, {
          params: Promise.resolve({ provider: 'test-provider' }),
        });

        if (trigger === RequestTrigger.Chat) {
          expect(resolvePublicLawChatContext).toHaveBeenCalledWith(
            expect.objectContaining({
              agentId: 'inbox-agent',
              messages: publicLawDialogue,
              userId: 'test-user-id',
            }),
          );
          expect(chat.mock.calls[0][0].messages).toEqual([
            { content: `Public source [1]: ${source}`, role: 'system' },
            ...messages,
          ]);
          expect(await response.text()).toBe(
            'event: grounding\ndata: {"publicLaw":{"status":"found"}}\n\n' + providerOutput,
          );
        } else {
          expect(resolvePublicLawChatContext).not.toHaveBeenCalled();
          expect(chat.mock.calls[0][0].messages).toEqual(messages);
          expect(await response.text()).toBe(providerOutput);
        }
        expect(chat.mock.calls[0][0]).not.toHaveProperty('publicLawDialogue');
      },
    );

    it.each([undefined, 'topic-123'])(
      'should pass topic %s to chat runtime metadata',
      async (topicId) => {
        const mockParams = Promise.resolve({ provider: 'test-provider' });
        const mockChatPayload = { message: 'Hello, world!' };
        request = new Request(new URL('https://test.com'), {
          method: 'POST',
          headers: topicId ? { [REQUEST_TOPIC_ID_HEADER]: topicId } : {},
          body: JSON.stringify(mockChatPayload),
        });

        const mockChatResponse: any = { success: true, message: 'Reply from agent' };
        const mockRuntime: LobeRuntimeAI = {
          baseURL: 'abc',
          chat: vi.fn().mockResolvedValue(mockChatResponse),
        };

        vi.mocked(initModelRuntimeFromDB).mockResolvedValue(new ModelRuntime(mockRuntime));

        const response = await POST(request as unknown as Request, { params: mockParams });

        expect(response).toEqual(mockChatResponse);
        expect(mockRuntime.chat).toHaveBeenCalledWith(mockChatPayload, {
          metadata: { topicId, trigger: RequestTrigger.Chat },
          user: 'test-user-id',
          signal: expect.anything(),
        });
      },
    );

    it('should return an error response when chat completion fails', async () => {
      const mockParams = Promise.resolve({ provider: 'test-provider' });
      const mockChatPayload = { message: 'Hello, world!' };
      request = new Request(new URL('https://test.com'), {
        method: 'POST',
        body: JSON.stringify(mockChatPayload),
      });

      const mockErrorResponse = {
        errorType: ChatErrorType.InternalServerError,
        error: { errorMessage: 'Something went wrong', errorType: 500 },
        errorMessage: 'Something went wrong',
      };

      const mockRuntime: LobeRuntimeAI = {
        baseURL: 'abc',
        chat: vi.fn().mockRejectedValue(mockErrorResponse),
      };

      vi.mocked(initModelRuntimeFromDB).mockResolvedValue(new ModelRuntime(mockRuntime));

      const response = await POST(request, { params: mockParams });

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        body: {
          errorMessage: 'Something went wrong',
          error: {
            errorMessage: 'Something went wrong',
            errorType: 500,
          },
          provider: MANAGED_PROVIDER_ID,
        },
        errorType: 500,
      });
    });
    it('answers a structured error when the response body fails before its first byte', async () => {
      // A routed chat buffers bytes until visible output, so an empty completion errors the
      // body before anything is sent; returning it as-is made Next.js answer with its 500 page.
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          controller.error(new ModelEmptyError(undefined, { finishReason: 'MAX_TOKENS' }));
        },
      });
      const mockRuntime: LobeRuntimeAI = {
        baseURL: 'abc',
        chat: vi.fn().mockResolvedValue(new Response(body)),
      };
      vi.mocked(initModelRuntimeFromDB).mockResolvedValue(new ModelRuntime(mockRuntime));

      const response = await POST(request, {
        params: Promise.resolve({ provider: 'test-provider' }),
      });

      expect(response.status).toBe(471);
      expect(await response.json()).toMatchObject({
        body: { provider: MANAGED_PROVIDER_ID },
        errorType: AgentRuntimeErrorType.ModelEmptyCompletion,
      });
    });

    it('streams a response whose body yields bytes', async () => {
      const mockRuntime: LobeRuntimeAI = {
        baseURL: 'abc',
        chat: vi.fn().mockResolvedValue(new Response('event: text\ndata: "OK"\n\n')),
      };
      vi.mocked(initModelRuntimeFromDB).mockResolvedValue(new ModelRuntime(mockRuntime));

      const response = await POST(request, {
        params: Promise.resolve({ provider: 'test-provider' }),
      });

      expect(response.status).toBe(200);
      expect(await response.text()).toBe('event: text\ndata: "OK"\n\n');
    });
  });
});
