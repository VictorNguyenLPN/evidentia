// @vitest-environment node
import { expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import {
  getManagedAiRuntimeState,
  getManagedModelRoutes,
  setManagedProviderEnabled,
  updateManagedProviderOrder,
} from './managedAi';

const instance = vi.hoisted(() => ({
  construct: vi.fn(),
  getAiProviderList: vi.fn(),
  getEnabledModels: vi.fn(),
  toggleProviderEnabled: vi.fn(),
  updateOrder: vi.fn(),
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
    aiProviderModel = instance;
  },
}));

it('returns one managed choice per model and keeps ordered upstream routes', async () => {
  const db = {} as LobeChatDatabase;
  instance.getAiProviderList.mockResolvedValue([
    { enabled: true, id: 'primary', sort: 2, source: 'custom' },
    { enabled: true, id: 'secondary', sort: 1, source: 'custom' },
    { enabled: true, id: 'excluded-provider', source: 'builtin' },
    { enabled: false, id: 'disabled', source: 'custom' },
  ]);
  instance.getEnabledModels.mockResolvedValue([
    {
      config: { deploymentName: 'internal-primary-id' },
      id: 'model',
      providerId: 'primary',
      type: 'chat',
    },
    { id: 'model', providerId: 'secondary', type: 'chat' },
    { id: 'model', providerId: 'disabled', type: 'chat' },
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
  expect(runtime.enabledChatAiProviders.map(({ id }) => id)).toEqual(['evidentia']);
  expect(runtime.enabledAiModels).toEqual([
    expect.objectContaining({ config: {}, id: 'model', providerId: 'evidentia' }),
  ]);
  expect(runtime.runtimeConfig).toEqual({});
});

const transactionDB = () => {
  const tx = { execute: vi.fn() };
  const db = { transaction: async (callback: (db: typeof tx) => Promise<unknown>) => callback(tx) };
  return db as unknown as LobeChatDatabase;
};

it('clears the old rank when disabling and appends after every enabled provider on re-enable', async () => {
  const db = transactionDB();
  await expect(setManagedProviderEnabled(db, 're-enabled', false)).resolves.toEqual([
    { id: 're-enabled', sort: null },
  ]);
  expect(instance.toggleProviderEnabled).toHaveBeenLastCalledWith('re-enabled', false);

  instance.getAiProviderList.mockResolvedValue([
    { enabled: true, id: 'unranked', source: 'custom' },
    { enabled: false, id: 're-enabled', sort: 0, source: 'custom' },
    { enabled: true, id: 'first', sort: 0, source: 'custom' },
    { enabled: true, id: 'next', sort: 2, source: 'custom' },
  ]);
  await expect(setManagedProviderEnabled(db, 're-enabled', true)).resolves.toEqual([
    { id: 'next', sort: 1 },
    { id: 'unranked', sort: 2 },
    { id: 're-enabled', sort: 3 },
  ]);
  expect(instance.updateOrder).toHaveBeenLastCalledWith([
    { id: 'next', sort: 1 },
    { id: 'unranked', sort: 2 },
  ]);
  expect(instance.toggleProviderEnabled).toHaveBeenLastCalledWith('re-enabled', true, 3);
});

it('ignores a stale modal rank for a provider that has been disabled', async () => {
  instance.getAiProviderList.mockResolvedValue([
    { enabled: true, id: 'first', source: 'custom' },
    { enabled: false, id: 'disabled', source: 'custom' },
  ]);
  await updateManagedProviderOrder(transactionDB(), [
    { id: 'disabled', sort: 0 },
    { id: 'first', sort: 1 },
  ]);
  expect(instance.updateOrder).toHaveBeenLastCalledWith([{ id: 'first', sort: 1 }]);
});
