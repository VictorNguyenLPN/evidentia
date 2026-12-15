import { AgentRuntimeErrorType, ModelRuntime } from '@lobechat/model-runtime';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import { PersonalChatApi } from '.';
import { checkPersonalChatModel, initPersonalChatRuntime, runPersonalTask } from './runtime';

const secret = 'secret-test-key';
const payload = { messages: [], model: 'gpt-4o', stream: true };

afterEach(() => vi.restoreAllMocks());

const init = async (runtime: ModelRuntime) => {
  vi.spyOn(PersonalChatApi.prototype, 'getConnectionForRoute').mockResolvedValue({
    apiKey: secret,
    id: 'key-revision',
    models: [{ id: payload.model, name: 'GPT-4o' }],
    provider: 'openai',
  });
  const create = vi.spyOn(ModelRuntime, 'initializeWithProviderAsync').mockResolvedValue(runtime);
  const personal = await initPersonalChatRuntime(
    {} as LobeChatDatabase,
    'owner',
    'pinned',
    payload.model,
  );
  expect(create).toHaveBeenCalledWith(
    'openai',
    expect.objectContaining({
      apiKey: secret,
      baseURL: 'https://api.openai.com/v1',
    }),
  );
  return personal;
};

describe('personal chat runtime', () => {
  it('runs embedding with the pinned vendor and suppresses credential-bearing vendor errors', async () => {
    const db = {} as LobeChatDatabase;
    const selection = { model: 'text-embedding-3-small', provider: 'pinned' };
    const getConnection = vi
      .spyOn(PersonalChatApi.prototype, 'getTaskConnectionForRoute')
      .mockResolvedValue({ apiKey: secret, enableResponseApi: undefined, provider: 'openai' });
    const embeddings = vi
      .fn()
      .mockResolvedValueOnce([[0.1]])
      .mockRejectedValueOnce(new Error(secret));
    const create = vi
      .spyOn(ModelRuntime, 'initializeWithProviderAsync')
      .mockResolvedValue(new ModelRuntime({ embeddings }));
    const run = (workspaceId?: string) =>
      runPersonalTask(
        db,
        'owner',
        'embedding',
        selection,
        (runtime) => runtime.embeddings({ input: 'text', model: selection.model }),
        workspaceId,
      );

    await expect(run('workspace')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(getConnection).not.toHaveBeenCalled();
    await expect(run()).resolves.toEqual([[0.1]]);
    expect(getConnection).toHaveBeenCalledWith('embedding', selection.provider, selection.model);
    expect(create).toHaveBeenCalledWith('openai', expect.objectContaining({ apiKey: secret }));
    await expect(run()).rejects.toMatchObject({
      message: 'Personal API request failed. Check your connection in Provider settings.',
    });
  });

  it.each([
    ['groq', 'https://api.groq.com/openai/v1', 'openai/gpt-oss-20b'],
    ['openrouter', 'https://openrouter.ai/api/v1', 'anthropic/claude-haiku-5.5'],
  ] as const)(
    'uses the selected %s adapter and personal credential',
    async (provider, baseURL, model) => {
      const findConnection = vi
        .spyOn(PersonalChatApi.prototype, 'getConnectionForRoute')
        .mockResolvedValue({
          apiKey: secret,
          id: 'key-revision',
          models: [{ id: model, name: 'Fixture model' }],
          provider,
        });
      const event = 'event: text\ndata: "OK"\n\n';
      const chat = vi.fn().mockResolvedValue(new Response(event));
      const create = vi
        .spyOn(ModelRuntime, 'initializeWithProviderAsync')
        .mockResolvedValue(new ModelRuntime({ chat }));

      const runtime = await initPersonalChatRuntime(
        {} as LobeChatDatabase,
        'owner',
        'pinned',
        model,
      );
      expect(findConnection).toHaveBeenCalledWith('pinned', model);
      expect(create).toHaveBeenCalledWith(
        provider,
        expect.objectContaining({ apiKey: secret, baseURL }),
      );
      await expect((await runtime.chat({ ...payload, model }, undefined)).text()).resolves.toBe(
        event,
      );
      expect(chat).toHaveBeenCalledWith(expect.objectContaining({ model }), expect.anything());
    },
  );

  it('checks the configured model with the personal credential and hides vendor failures', async () => {
    const settings = new PersonalChatApi({} as LobeChatDatabase, 'owner');
    vi.spyOn(settings, 'getCredentials').mockResolvedValue({
      apiKey: secret,
      enableResponseApi: true,
      id: 'key-revision',
      models: [{ id: payload.model, name: 'GPT-4o' }],
      provider: 'openai',
    });
    const chat = vi
      .fn()
      .mockResolvedValueOnce(new Response('OK'))
      .mockResolvedValueOnce(new Response(`event: error\ndata: ${secret}\n\n`));
    vi.spyOn(ModelRuntime, 'initializeWithProviderAsync').mockResolvedValue(
      new ModelRuntime({ chat }),
    );

    await expect(checkPersonalChatModel(settings, 'openai', payload.model)).resolves.toEqual({
      ok: true,
    });
    expect(chat).toHaveBeenCalledWith(
      expect.objectContaining({ apiMode: 'responses', model: payload.model, stream: false }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    const error = await checkPersonalChatModel(settings, 'openai', payload.model).catch(
      (cause) => cause,
    );
    expect(error).toMatchObject({ code: 'BAD_GATEWAY' });
    expect(error.message).not.toContain(secret);
  });

  it('preserves the failure category without exposing the provider response', async () => {
    const personal = await init(
      new ModelRuntime({
        chat: async () => {
          throw {
            error: { message: secret },
            errorType: AgentRuntimeErrorType.InvalidProviderAPIKey,
          };
        },
      }),
    );
    const error = await personal.chat(payload, undefined).catch((cause) => cause);
    expect(error.errorType).toBe(AgentRuntimeErrorType.InvalidProviderAPIKey);
    expect(JSON.stringify(error)).not.toContain(secret);
  });

  it('removes provider error details from the stream and runtime callbacks', async () => {
    const onError = vi.fn();
    const personal = await init(
      new ModelRuntime({
        chat: async (_payload, options) => {
          await options?.callback?.onError?.({ message: secret });
          const stream = new ReadableStream({
            start(controller) {
              const encode = new TextEncoder();
              controller.enqueue(encode.encode('event: text\ndata: "Hello"\n\nevent: er'));
              controller.enqueue(encode.encode(`ror\ndata: {"message":"${secret}"}\n\n`));
              controller.close();
            },
          });
          return new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } });
        },
      }),
    );
    const body = await (await personal.chat(payload, { callback: { onError } })).text();
    expect(body).toContain('event: text\ndata: "Hello"\n\n');
    expect(body).toContain('event: error\ndata: ');
    expect(body).not.toContain(secret);
    expect(JSON.stringify(onError.mock.calls)).not.toContain(secret);
  });
});
