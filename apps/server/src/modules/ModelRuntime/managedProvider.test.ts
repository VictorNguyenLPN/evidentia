// @vitest-environment node
import type * as ModelRuntimeModule from '@lobechat/model-runtime';
import type { ChatMethodOptions } from '@lobechat/model-runtime';
import { RequestTrigger } from '@lobechat/types';
import { beforeEach, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';
import type * as ManagedAiModule from '@/server/services/managedAi';

import { initModelRuntimeFromDB } from '.';

const { googleChat, googleEmbeddings, openRouterChat, openRouterEmbeddings, routes, routing } =
  vi.hoisted(() => ({
    googleChat: vi.fn(),
    googleEmbeddings: vi.fn(),
    openRouterChat: vi.fn(),
    openRouterEmbeddings: vi.fn(),
    routes: vi.fn(),
    routing: vi.fn(),
  }));

vi.mock('@lobechat/model-runtime', async (original) => ({
  ...(await original<typeof ModelRuntimeModule>()),
  loadProviderRuntime: async (provider: string) =>
    class {
      chat = provider === 'google' ? googleChat : openRouterChat;
      embeddings = provider === 'google' ? googleEmbeddings : openRouterEmbeddings;
    },
}));
vi.mock('@/database/models/aiProvider', () => ({
  AiProviderModel: class {
    getAiProviderById = async () => ({ keyVaults: { apiKey: 'test-key' } });
  },
}));
vi.mock('@/server/services/managedAi', async (original) => ({
  ...(await original<typeof ManagedAiModule>()),
  getManagedModelRoutes: routes,
  getManagedProviderRouting: routing,
}));

const model = 'gemini-3.1-flash-lite';
const google = { id: model, providerId: 'google', type: 'chat' };
const openrouter = { id: model, providerId: 'openrouter', type: 'chat' };
const db = {} as LobeChatDatabase;
const payload = { messages: [{ content: 'Test', role: 'user' as const }], model };

beforeEach(() => {
  vi.resetAllMocks();
  routing.mockResolvedValue({ enabled: false });
  googleChat.mockImplementation(async () => new Response('google'));
  openRouterChat.mockImplementation(async () => new Response('openrouter'));
});

const success = (text: string) => async (_payload: unknown, options?: ChatMethodOptions) => {
  const final = { finishReason: 'STOP', text };
  await options?.callback?.onCompletion?.(final);
  await options?.callback?.onFinal?.(final);
  return new Response(text);
};

it('calls only the pinned provider before and after provider reordering', async () => {
  for (const candidates of [
    [openrouter, google],
    [google, openrouter],
  ]) {
    routes.mockResolvedValue(new Map([[model, candidates]]));
    const runtime = await initModelRuntimeFromDB(db, 'user', 'google');
    const response = await runtime.chat(payload, {});
    expect(await response.text()).toBe('google');
  }
  expect(googleChat).toHaveBeenCalledTimes(2);
  expect(openRouterChat).not.toHaveBeenCalled();
});

it('does not fail over when the pinned provider fails', async () => {
  routes.mockResolvedValue(new Map([[model, [google, openrouter]]]));
  googleChat.mockRejectedValue(new Error('Google unavailable'));

  const runtime = await initModelRuntimeFromDB(db, 'user', 'google');
  await expect(runtime.chat(payload, {})).rejects.toBeDefined();
  expect(googleChat).toHaveBeenCalled();
  expect(openRouterChat).not.toHaveBeenCalled();
});

it('uses the model card reasoning default for chat unless the request set reasoning', async () => {
  routes.mockResolvedValue(
    new Map([
      [
        model,
        [
          {
            ...google,
            settings: { reasoningEffort: { default: 'minimal', levels: ['minimal', 'low'] } },
          },
        ],
      ],
    ]),
  );
  const runtime = await initModelRuntimeFromDB(db, 'user', 'google');
  const options = { metadata: { trigger: RequestTrigger.Chat } };

  await runtime.chat(payload, options);
  await runtime.chat({ ...payload, reasoning_effort: 'none' }, options);

  expect(googleChat.mock.calls.map(([input]) => input.reasoning_effort)).toEqual([
    'minimal',
    'none',
  ]);
});

it('rejects a disabled pinned provider and uses the first managed route', async () => {
  routes.mockResolvedValueOnce(new Map([[model, [openrouter]]]));
  const pinned = await initModelRuntimeFromDB(db, 'user', 'google');
  await expect(pinned.chat(payload, {})).rejects.toBeDefined();

  routes.mockResolvedValueOnce(new Map([[model, [google, openrouter]]]));
  const legacy = await initModelRuntimeFromDB(db, 'user', 'evidentia');
  expect(await (await legacy.chat(payload, {})).text()).toBe('google');
  expect(googleChat).toHaveBeenCalledOnce();
  expect(openRouterChat).not.toHaveBeenCalled();
});

it('uses provider order when routing is enabled and resumes the saved provider when disabled', async () => {
  routing.mockResolvedValueOnce({ enabled: true });
  routes.mockResolvedValue(new Map([[model, [openrouter, google]]]));
  openRouterChat.mockImplementation(success('openrouter'));

  const routed = await initModelRuntimeFromDB(db, 'user', 'google');
  expect(await (await routed.chat(payload, {})).text()).toBe('openrouter');
  expect(googleChat).not.toHaveBeenCalled();

  const pinned = await initModelRuntimeFromDB(db, 'user', 'google');
  expect(await (await pinned.chat(payload, {})).text()).toBe('google');
  expect(openRouterChat).toHaveBeenCalledOnce();
});

it('tries the next provider after a failed attempt with routing enabled', async () => {
  routing.mockResolvedValue({ enabled: true });
  routes.mockResolvedValue(new Map([[model, [google, openrouter]]]));
  googleChat.mockRejectedValue(new Error('Google unavailable'));
  openRouterChat.mockImplementation(success('openrouter'));

  const routed = await initModelRuntimeFromDB(db, 'user', 'evidentia');
  expect(await (await routed.chat(payload, {})).text()).toBe('openrouter');
  expect(googleChat).toHaveBeenCalledBefore(openRouterChat);
});

it('keeps embeddings tied to the saved provider when routing is enabled', async () => {
  routing.mockResolvedValue({ enabled: true });
  routes.mockResolvedValue(
    new Map([[model, [openrouter, google].map((entry) => ({ ...entry, type: 'embedding' }))]]),
  );
  googleEmbeddings.mockResolvedValue([[1, 2]]);

  const routed = await initModelRuntimeFromDB(db, 'user', 'google');
  await expect(routed.embeddings({ input: ['source'], model })).resolves.toEqual([[1, 2]]);
  expect(googleEmbeddings).toHaveBeenCalledOnce();
  expect(openRouterEmbeddings).not.toHaveBeenCalled();
});
