// @vitest-environment node
import { expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import { getManagedAiRuntimeState, getManagedModelRoutes } from './managedAi';

const instance = vi.hoisted(() => ({
  construct: vi.fn(),
  getAiProviderList: vi.fn(),
  getEnabledModels: vi.fn(),
}));

vi.mock('@/server/globalConfig', () => ({
  getServerGlobalConfig: async () => ({ aiProvider: {} }),
}));
vi.mock('@/database/repositories/aiInfra', () => ({
  AiInfraRepos: class {
    constructor(...args: unknown[]) {
      instance.construct(...args);
    }
    getAiProviderList = instance.getAiProviderList;
    getEnabledModels = instance.getEnabledModels;
  },
}));

it('keeps all enabled channels in admin order and exposes one secret-free model', async () => {
  const db = {} as LobeChatDatabase;
  instance.getAiProviderList.mockResolvedValue([
    { id: 'primary', sort: 2, source: 'custom' },
    { id: 'secondary', sort: 1, source: 'custom' },
    { id: 'excluded-provider', source: 'builtin' },
  ]);
  instance.getEnabledModels.mockResolvedValue([
    {
      config: { deploymentName: 'internal-primary-id' },
      id: 'model',
      providerId: 'primary',
      type: 'chat',
    },
    { id: 'model', providerId: 'secondary', type: 'chat' },
    { id: 'excluded', providerId: 'excluded-provider', type: 'chat' },
  ]);

  const routes = await getManagedModelRoutes(db);
  expect(routes.get('model')?.map(({ providerId }) => providerId)).toEqual([
    'secondary',
    'primary',
  ]);
  expect(routes.has('excluded')).toBe(false);
  expect(instance.construct).toHaveBeenLastCalledWith(db, null, {});

  const runtime = await getManagedAiRuntimeState(db);
  expect(runtime.enabledAiModels).toEqual([
    expect.objectContaining({ id: 'model', providerId: 'evidentia' }),
  ]);
  expect(runtime.runtimeConfig.evidentia.keyVaults).toEqual({});
});
