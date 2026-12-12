import type * as FetchSSE from '@lobechat/fetch-sse';
import { getMessageError } from '@lobechat/fetch-sse';
import { type Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { aiProviderSelectors } from '@/store/aiInfra';

import { createHeaderWithAuth } from './_auth';
import { initializeWithClientStore } from './chat/mecha';
import { ModelsService } from './models';

vi.stubGlobal('fetch', vi.fn());

vi.mock('@lobechat/fetch-sse', async () => {
  const actual = (await vi.importActual('@lobechat/fetch-sse')) as typeof FetchSSE;

  return {
    ...actual,
    getMessageError: vi.fn(actual.getMessageError),
  };
});

vi.mock('@/const/version', () => ({
  isDesktop: false,
}));

vi.mock('./_auth', () => ({
  createHeaderWithAuth: vi.fn(async () => ({})),
}));

vi.mock('./chat/helper', () => ({
  resolveRuntimeProvider: vi.fn((provider: string) => provider),
}));

vi.mock('./chat/mecha', () => ({
  initializeWithClientStore: vi.fn(),
}));

const oneShotRelay = vi.hoisted(() => ({
  needsRelay: vi.fn((_provider?: string) => false),
  run: vi.fn(async (_provider: string | undefined, request: (relay?: any) => Promise<any>) =>
    request(),
  ),
}));
vi.mock('./llmRelay', () => ({ oneShotRelay }));

const getBusinessTrpcHeaders = vi.hoisted(() => vi.fn(async () => ({}) as Record<string, string>));
vi.mock('@/business/client/trpc-headers', () => ({ getBusinessTrpcHeaders }));

const RELAY = {
  channel: 'llmcall:user-1:abcdefgh',
  headers: { 'x-lobe-client-id': 'tab-1', 'x-lobe-llm-relay-channel': 'llmcall:user-1:abcdefgh' },
};

vi.mock('@/store/aiInfra', () => ({
  aiProviderSelectors: {
    isProviderFetchOnClient: () => () => false,
  },
  getAiInfraStoreState: () => ({}),
}));

vi.mock('@/store/user', () => ({
  useUserStore: {
    getState: vi.fn(),
  },
}));

vi.mock('@/store/user/selectors', () => ({
  modelConfigSelectors: {
    isProviderFetchOnClient: () => () => false,
  },
}));

// 创建一个测试用的 ModelsService 实例
const modelsService = new ModelsService();

const mockedCreateHeaderWithAuth = vi.mocked(createHeaderWithAuth);
const mockedGetMessageError = vi.mocked(getMessageError);
const mockedInitializeWithClientStore = vi.mocked(initializeWithClientStore);

describe('ModelsService', () => {
  beforeEach(() => {
    (fetch as Mock).mockReset();
    getBusinessTrpcHeaders.mockReset().mockResolvedValue({});
    mockedCreateHeaderWithAuth.mockClear();
    mockedGetMessageError.mockClear();
    mockedInitializeWithClientStore.mockClear();
    oneShotRelay.needsRelay.mockReset().mockReturnValue(false);
    oneShotRelay.run.mockClear();
  });

  describe('one-shot relay', () => {
    const relayTo = () => {
      const spyIsClient = vi
        .spyOn(aiProviderSelectors, 'isProviderFetchOnClient')
        .mockReturnValue(() => true);
      oneShotRelay.needsRelay.mockReturnValue(true);
      oneShotRelay.run.mockImplementationOnce(async (_provider, request) => request(RELAY));
      return () => {
        spyIsClient.mockRestore();
        oneShotRelay.needsRelay.mockReturnValue(false);
      };
    };

    it('sends workspace and relay headers with download requests', async () => {
      getBusinessTrpcHeaders.mockResolvedValueOnce({ 'X-Workspace-Id': 'ws-1' });
      const restore = relayTo();

      (fetch as Mock).mockResolvedValueOnce(new Response(null));
      await modelsService.downloadModel({ model: 'qwen3:1.7b', provider: 'ollama' });
      expect(fetch).toHaveBeenLastCalledWith(
        '/webapi/models/ollama/pull',
        expect.objectContaining({ headers: { ...RELAY.headers, 'X-Workspace-Id': 'ws-1' } }),
      );
      restore();
    });

    it('downloads an Ollama model through the server, reading progress inside the relay', async () => {
      const restore = relayTo();
      (fetch as Mock).mockResolvedValueOnce(
        new Response('{"status":"pulling","completed":1,"total":2}\n'),
      );
      const onProgress = vi.fn();

      await modelsService.downloadModel(
        { model: 'qwen3:1.7b', provider: 'ollama' },
        { onProgress },
      );

      expect(fetch).toHaveBeenCalledWith(
        '/webapi/models/ollama/pull',
        expect.objectContaining({ headers: RELAY.headers, method: 'POST' }),
      );
      expect(onProgress).toHaveBeenCalledWith({ completed: 1, status: 'pulling', total: 2 });
      // abortPull() must also end a wait for the relay channel.
      expect(oneShotRelay.run).toHaveBeenCalledWith('ollama', expect.any(Function), {
        signal: expect.any(AbortSignal),
      });
      expect(mockedInitializeWithClientStore).not.toHaveBeenCalled();
      restore();
    });
  });

  describe('getModels', () => {
    it.each(['openai', 'custom-provider', 'ollama'])(
      'lists %s models through its server endpoint, even with client fetching configured',
      async (provider) => {
        const spyIsClient = vi
          .spyOn(aiProviderSelectors, 'isProviderFetchOnClient')
          .mockReturnValue(() => true);
        oneShotRelay.needsRelay.mockReturnValue(true);
        getBusinessTrpcHeaders.mockResolvedValueOnce({ 'X-Workspace-Id': 'ws-1' });
        const models = [{ id: 'model-1' }];
        (fetch as Mock).mockResolvedValueOnce(new Response(JSON.stringify(models)));

        await expect(modelsService.getModels(provider)).resolves.toEqual(models);

        expect(fetch).toHaveBeenCalledWith(`/webapi/models/${provider}`, {
          headers: { 'X-Workspace-Id': 'ws-1' },
        });
        expect(oneShotRelay.run).not.toHaveBeenCalled();
        expect(mockedInitializeWithClientStore).not.toHaveBeenCalled();
        spyIsClient.mockRestore();
      },
    );

    it('should throw model fetch error details when server response is not ok', async () => {
      (fetch as Mock).mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            body: {
              error: {
                message: 'Cloudflare models API returned an invalid response',
                name: 'Error',
              },
              message: 'Cloudflare models API returned an invalid response',
              provider: 'cloudflare',
            },
            errorType: 'ProviderBizError',
          }),
          { status: 471 },
        ),
      );

      await expect(modelsService.getModels('cloudflare')).rejects.toThrow(
        'Cloudflare models API returned an invalid response',
      );
    });

    it('should fall back to translated error message when server error body has no message', async () => {
      mockedGetMessageError.mockResolvedValueOnce({
        body: {
          provider: 'cloudflare',
        },
        message: 'fallback model fetch failure',
        type: 'ProviderBizError',
      });
      (fetch as Mock).mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            body: {
              provider: 'cloudflare',
            },
            errorType: 'ProviderBizError',
          }),
          { status: 471 },
        ),
      );

      await expect(modelsService.getModels('cloudflare')).rejects.toThrow(
        'fallback model fetch failure',
      );
    });

    it('should propagate server fetch network errors', async () => {
      (fetch as Mock).mockRejectedValueOnce(new Error('network down'));

      await expect(modelsService.getModels('openai')).rejects.toThrow('network down');
    });
  });
});
