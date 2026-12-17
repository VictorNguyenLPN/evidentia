// @vitest-environment node
import type * as BusinessConst from '@lobechat/business-const';
import { OFFICIAL_PROVIDER_DISABLE_ERROR } from '@lobechat/business-const';
import { RequestTrigger } from '@lobechat/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AiModelModel } from '@/database/models/aiModel';
import { AiProviderModel } from '@/database/models/aiProvider';
import { AiInfraRepos } from '@/database/repositories/aiInfra';
import { getServerGlobalConfig } from '@/server/globalConfig';
import { KeyVaultsGateKeeper } from '@/server/modules/KeyVaultsEncrypt';
import { initManagedProviderRuntime } from '@/server/modules/ModelRuntime';
import { type AiProviderDetailItem, type AiProviderRuntimeState } from '@/types/aiProvider';

import { aiProviderRouter } from './aiProvider';

vi.mock('@/server/services/admin/aiChanges', () => ({
  withAdminAiChange: (db: unknown, _event: unknown, write: (db: unknown) => unknown) => write(db),
}));

const systemRole = vi.hoisted(() => vi.fn());
const mockManagedState = vi.hoisted(() => vi.fn());
const mockSetManagedProviderEnabled = vi.hoisted(() => vi.fn());
const mockUpdateManagedProviderOrder = vi.hoisted(() => vi.fn());
vi.mock('@/database/core/dbAdaptor', () => ({
  getServerDB: async () => ({ query: { users: { findFirst: systemRole } } }),
}));
vi.mock('@/server/services/managedAi', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  getManagedAiRuntimeState: mockManagedState,
  setManagedProviderEnabled: mockSetManagedProviderEnabled,
  updateManagedProviderOrder: mockUpdateManagedProviderOrder,
}));
vi.mock('@/server/globalConfig');
vi.mock('@/server/modules/KeyVaultsEncrypt');
vi.mock('@/database/repositories/aiInfra');
vi.mock('@/database/models/aiModel');
vi.mock('@/database/models/aiProvider');
vi.mock('@/database/models/user');
vi.mock('@/server/modules/ModelRuntime', () => ({
  initManagedProviderRuntime: vi.fn(),
}));

vi.mock('@lobechat/business-const', async () => {
  const actual = await vi.importActual<typeof BusinessConst>('@lobechat/business-const');

  return {
    ...actual,
    BRANDING_PROVIDER: 'lobehub',
    ENABLE_BUSINESS_FEATURES: true,
    isOfficialProvider: (id: string) => id === 'lobehub',
  };
});

describe('aiProviderRouter', () => {
  const mockUserId = 'test-user-id';
  const mockProviderId = 'test-provider-id';
  const mockEncrypt = vi.fn();
  const mockDecrypt = vi.fn();

  const mockGateKeeper = {
    encrypt: mockEncrypt,
    decrypt: mockDecrypt,
  };

  const mockProviderDetail: AiProviderDetailItem = {
    id: mockProviderId,
    name: 'Test Provider',
    enabled: true,
    description: 'Test Description',
    source: 'custom',
    settings: {},
  };

  const mockRuntimeState: AiProviderRuntimeState = {
    enabledAiModels: [],
    enabledAiProviders: [],
    enabledChatAiProviders: [],
    enabledImageAiProviders: [],
    enabledVideoAiProviders: [],
    runtimeConfig: {},
  };

  beforeEach(() => {
    vi.clearAllMocks();
    systemRole.mockResolvedValue({ role: 'admin' });
    mockManagedState.mockResolvedValue(mockRuntimeState);
    // Keep the automock default (no configs) so a per-test override doesn't leak
    vi.mocked(AiModelModel).prototype.getAllModelReasoningConfigs = vi.fn();

    vi.mocked(getServerGlobalConfig).mockReturnValue({
      aiProvider: {},
    } as any);

    vi.mocked(KeyVaultsGateKeeper.initWithEnvKey).mockResolvedValue(mockGateKeeper as any);
  });

  const createMockContext = () => ({
    userId: mockUserId,
  });

  describe('checkProviderConnectivity', () => {
    it('should pass api trigger metadata to the runtime connectivity check', async () => {
      const mockChat = vi.fn().mockResolvedValue(new Response('{}'));
      const mockGetDetail = vi
        .fn()
        .mockResolvedValue({ ...mockProviderDetail, checkModel: 'gpt-4' });

      vi.mocked(AiInfraRepos).prototype.getAiProviderDetail = mockGetDetail;
      vi.mocked(initManagedProviderRuntime).mockResolvedValue({ chat: mockChat } as any);

      const caller = aiProviderRouter.createCaller(createMockContext());
      const result = await caller.checkProviderConnectivity({ id: mockProviderId });

      expect(result).toEqual({ model: 'gpt-4', ok: true });
      expect(mockChat).toHaveBeenCalledWith(
        {
          messages: [{ content: 'Hi', role: 'user' }],
          model: 'gpt-4',
          stream: false,
          temperature: 0,
        },
        {
          metadata: { trigger: RequestTrigger.Api },
          signal: expect.any(AbortSignal),
        },
      );
    });

    // A relayed check streams even with `stream: false`: the device's provider
    // failure is an `error` event in a 200 body, not an error status.
    it('reports a provider error carried in the response stream as a failed check', async () => {
      const body = 'event: error\ndata: {"errorType":"OllamaServiceUnavailable"}\n\n';
      vi.mocked(AiInfraRepos).prototype.getAiProviderDetail = vi
        .fn()
        .mockResolvedValue({ ...mockProviderDetail, checkModel: 'gpt-4' });
      vi.mocked(initManagedProviderRuntime).mockResolvedValue({
        chat: vi.fn().mockResolvedValue(new Response(body)),
      } as any);

      const caller = aiProviderRouter.createCaller(createMockContext());
      const result = await caller.checkProviderConnectivity({ id: mockProviderId });

      expect(result).toEqual({
        error: 'Provider stream returned an error.',
        model: 'gpt-4',
        ok: false,
      });
    });

    describe('credentials check mode', () => {
      it('verifies a credentials-mode provider without a check model or chat', async () => {
        const mockChat = vi.fn();
        const mockCheckCredentials = vi.fn().mockResolvedValue({ balance: 100.5 });
        vi.mocked(AiInfraRepos).prototype.getAiProviderDetail = vi.fn().mockResolvedValue({
          ...mockProviderDetail,
          id: 'fal',
          settings: { checkMode: 'credentials' },
          source: 'builtin',
        });
        vi.mocked(initManagedProviderRuntime).mockResolvedValue({
          chat: mockChat,
          checkCredentials: mockCheckCredentials,
        } as any);

        const caller = aiProviderRouter.createCaller(createMockContext());
        const result = await caller.checkProviderConnectivity({ id: 'fal' });

        expect(result).toEqual({ balance: 100.5, ok: true });
        expect(mockCheckCredentials).toHaveBeenCalledTimes(1);
        expect(mockChat).not.toHaveBeenCalled();
      });

      it('reports a rejected key with its error type and gateway message', async () => {
        vi.mocked(AiInfraRepos).prototype.getAiProviderDetail = vi.fn().mockResolvedValue({
          ...mockProviderDetail,
          id: 'fal',
          settings: { checkMode: 'credentials' },
          source: 'builtin',
        });
        vi.mocked(initManagedProviderRuntime).mockResolvedValue({
          checkCredentials: vi.fn().mockRejectedValue({
            error: { code: 401, message: 'Unauthorized', provider: 'fal' },
            errorType: 'InvalidProviderAPIKey',
          }),
        } as any);

        const caller = aiProviderRouter.createCaller(createMockContext());
        const result = await caller.checkProviderConnectivity({ id: 'fal' });

        expect(result).toEqual({
          error: 'InvalidProviderAPIKey: Unauthorized',
          errorType: 'InvalidProviderAPIKey',
          ok: false,
        });
      });

      it('reports a missing key raised while building the runtime', async () => {
        vi.mocked(AiInfraRepos).prototype.getAiProviderDetail = vi.fn().mockResolvedValue({
          ...mockProviderDetail,
          id: 'fal',
          settings: { checkMode: 'credentials' },
          source: 'builtin',
        });
        vi.mocked(initManagedProviderRuntime).mockRejectedValue({
          errorType: 'InvalidProviderAPIKey',
        });

        const caller = aiProviderRouter.createCaller(createMockContext());
        const result = await caller.checkProviderConnectivity({ id: 'fal' });

        expect(result).toEqual({
          error: 'InvalidProviderAPIKey',
          errorType: 'InvalidProviderAPIKey',
          ok: false,
        });
      });

      it('honours checkMode stored on a provider detail', async () => {
        const mockCheckCredentials = vi.fn().mockResolvedValue({});
        vi.mocked(AiInfraRepos).prototype.getAiProviderDetail = vi
          .fn()
          .mockResolvedValue({ ...mockProviderDetail, settings: { checkMode: 'credentials' } });
        vi.mocked(initManagedProviderRuntime).mockResolvedValue({
          checkCredentials: mockCheckCredentials,
        } as any);

        const caller = aiProviderRouter.createCaller(createMockContext());
        const result = await caller.checkProviderConnectivity({ id: mockProviderId });

        expect(result).toEqual({ ok: true });
      });

      it('fails clearly when the runtime has no credential check', async () => {
        vi.mocked(AiInfraRepos).prototype.getAiProviderDetail = vi.fn().mockResolvedValue({
          ...mockProviderDetail,
          id: 'fal',
          settings: { checkMode: 'credentials' },
          source: 'builtin',
        });
        vi.mocked(initManagedProviderRuntime).mockResolvedValue({
          checkCredentials: vi.fn().mockResolvedValue(undefined),
        } as any);

        const caller = aiProviderRouter.createCaller(createMockContext());
        const result = await caller.checkProviderConnectivity({ id: 'fal' });

        expect(result).toEqual({
          error: 'This provider does not support a credential check.',
          ok: false,
        });
      });

      it('still chats when a model is passed explicitly', async () => {
        const mockChat = vi.fn().mockResolvedValue(new Response('{}'));
        const mockCheckCredentials = vi.fn();
        vi.mocked(AiInfraRepos).prototype.getAiProviderDetail = vi.fn().mockResolvedValue({
          ...mockProviderDetail,
          id: 'fal',
          settings: { checkMode: 'credentials' },
          source: 'builtin',
        });
        vi.mocked(initManagedProviderRuntime).mockResolvedValue({
          chat: mockChat,
          checkCredentials: mockCheckCredentials,
        } as any);

        const caller = aiProviderRouter.createCaller(createMockContext());
        const result = await caller.checkProviderConnectivity({ id: 'fal', model: 'x' });

        expect(result).toEqual({ model: 'x', ok: true });
        expect(mockCheckCredentials).not.toHaveBeenCalled();
      });
    });
  });

  describe('createAiProvider', () => {
    it('creates a new system provider disabled until it is ready to serve', async () => {
      const mockCreate = vi.fn().mockResolvedValue({ id: mockProviderId });
      vi.mocked(AiProviderModel).prototype.create = mockCreate;

      const caller = aiProviderRouter.createCaller(createMockContext());
      const result = await caller.createAiProvider({
        id: mockProviderId,
        name: 'Test Provider',
        source: 'custom',
      });

      expect(result).toBe(mockProviderId);
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          enabled: false,
          id: mockProviderId,
          name: 'Test Provider',
        }),
        mockGateKeeper.encrypt,
      );
    });
  });

  describe('getAiProviderById', () => {
    it('should get AI provider by id', async () => {
      const mockGetDetail = vi.fn().mockResolvedValue({
        ...mockProviderDetail,
        keyVaults: { apiKey: 'private-test-key', baseURL: 'https://api.example.com/v1' },
      });
      vi.mocked(AiInfraRepos).prototype.getAiProviderDetail = mockGetDetail;

      const caller = aiProviderRouter.createCaller(createMockContext());
      const result = await caller.getAiProviderById({ id: mockProviderId });

      expect(result).toEqual({
        ...mockProviderDetail,
        fetchOnClient: false,
        keyVaults: { baseURL: 'https://api.example.com/v1' },
      });
      expect(mockGetDetail).toHaveBeenCalledWith(
        mockProviderId,
        KeyVaultsGateKeeper.getUserKeyVaults,
      );
    });
  });

  describe('getAiProviderList', () => {
    it('lists supported builtin providers and existing custom providers', async () => {
      const providers = ['openai', 'anthropic', 'google', 'groq', 'openrouter'].map((id) => ({
        ...mockProviderDetail,
        id,
        source: 'builtin',
      }));
      const customProvider = { ...mockProviderDetail, enabled: false };
      const mockGetList = vi
        .fn()
        .mockResolvedValue([
          ...providers,
          { ...mockProviderDetail, id: 'deepseek', source: 'builtin' },
          customProvider,
        ]);
      vi.mocked(AiInfraRepos).prototype.getAiProviderList = mockGetList;
      const modelCounts = new Map([
        ['google', { enabled: 2, total: 5 }],
        [customProvider.id, { enabled: 0, total: 0 }],
      ]);
      const getModelCounts = vi.fn().mockResolvedValue(modelCounts);
      vi.mocked(AiInfraRepos).prototype.getAiProviderModelCounts = getModelCounts;

      const caller = aiProviderRouter.createCaller(createMockContext());
      const result = await caller.getAiProviderList();

      expect(result).toEqual(
        [...providers, customProvider].map((provider) => ({
          ...provider,
          modelCounts: modelCounts.get(provider.id),
        })),
      );
      expect(getModelCounts).toHaveBeenCalledExactlyOnceWith([
        ...providers.map(({ id }) => id),
        customProvider.id,
      ]);
      expect(mockGetList).toHaveBeenCalled();
    });
  });

  describe('public model catalog', () => {
    it('allows members to read the shared catalog but denies provider credentials and writes', async () => {
      systemRole.mockResolvedValue({ role: 'user' });
      const caller = aiProviderRouter.createCaller(createMockContext());
      await expect(caller.getAiProviderRuntimeState({})).resolves.toMatchObject(mockRuntimeState);
      await expect(caller.getAiProviderList()).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(caller.getAiProviderById({ id: mockProviderId })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await expect(
        caller.toggleProviderEnabled({ id: mockProviderId, enabled: false }),
      ).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
      await expect(caller.getProviderBindingRuntime({ id: mockProviderId })).resolves.toEqual({
        enabled: false,
        enabledModels: [],
      });
    });

    it('retains the member’s personal reasoning preferences', async () => {
      const modelReasoningConfigs = { 'evidentia/model': { reasoningEffort: 'high' } };
      vi.mocked(AiModelModel).prototype.getAllModelReasoningConfigs = vi
        .fn()
        .mockResolvedValue(modelReasoningConfigs);
      const result = await aiProviderRouter
        .createCaller(createMockContext())
        .getAiProviderRuntimeState({});
      expect(result.modelReasoningConfigs).toEqual(modelReasoningConfigs);
    });
  });

  describe('removeAiProvider', () => {
    it('should remove AI provider', async () => {
      const mockDelete = vi.fn();
      vi.mocked(AiProviderModel).prototype.delete = mockDelete;

      const caller = aiProviderRouter.createCaller(createMockContext());
      await caller.removeAiProvider({ id: mockProviderId });

      expect(mockDelete).toHaveBeenCalledWith(mockProviderId);
    });
  });

  describe('toggleProviderEnabled', () => {
    it('returns the updated ranks after toggling a provider', async () => {
      const ranks = [{ id: mockProviderId, sort: 2 }];
      mockSetManagedProviderEnabled.mockResolvedValueOnce(ranks);
      const caller = aiProviderRouter.createCaller(createMockContext());
      await expect(
        caller.toggleProviderEnabled({ enabled: true, id: mockProviderId }),
      ).resolves.toEqual(ranks);

      expect(mockSetManagedProviderEnabled).toHaveBeenCalledWith(
        expect.anything(),
        mockProviderId,
        true,
      );
    });

    it('should reject disabling the official provider', async () => {
      const caller = aiProviderRouter.createCaller(createMockContext());

      await expect(
        caller.toggleProviderEnabled({
          enabled: false,
          id: 'lobehub',
        }),
      ).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        message: OFFICIAL_PROVIDER_DISABLE_ERROR,
      });

      expect(mockSetManagedProviderEnabled).not.toHaveBeenCalled();
    });
  });

  describe('updateAiProvider', () => {
    it('should update AI provider', async () => {
      const mockUpdate = vi.fn();
      vi.mocked(AiProviderModel).prototype.update = mockUpdate;

      const caller = aiProviderRouter.createCaller(createMockContext());
      await caller.updateAiProvider({
        id: mockProviderId,
        value: { name: 'Updated Provider' },
      });

      expect(mockUpdate).toHaveBeenCalledWith(mockProviderId, {
        name: 'Updated Provider',
      });
    });
  });

  describe('updateAiProviderConfig', () => {
    it('should update AI provider config', async () => {
      const mockUpdateConfig = vi.fn();
      vi.mocked(AiProviderModel).prototype.updateConfig = mockUpdateConfig;

      const caller = aiProviderRouter.createCaller(createMockContext());
      await caller.updateAiProviderConfig({
        id: mockProviderId,
        value: { checkModel: 'gpt-4' },
      });

      expect(mockUpdateConfig).toHaveBeenCalledWith(
        mockProviderId,
        { checkModel: 'gpt-4', fetchOnClient: false, keyVaults: {} },
        mockGateKeeper.encrypt,
        KeyVaultsGateKeeper.getUserKeyVaults,
      );
    });
  });

  describe('updateAiProviderOrder', () => {
    it('should update AI provider order', async () => {
      const sortMap = [{ id: mockProviderId, sort: 1 }];
      const caller = aiProviderRouter.createCaller(createMockContext());
      await caller.updateAiProviderOrder({ sortMap });

      expect(mockUpdateManagedProviderOrder).toHaveBeenCalledWith(expect.anything(), sortMap);
    });
  });
});
