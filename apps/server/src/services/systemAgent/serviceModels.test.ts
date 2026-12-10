// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import { validateServiceModelRoles } from './serviceModels';

const mocks = vi.hoisted(() => ({
  getAiProviderModelList: vi.fn(),
  getServerGlobalConfig: vi.fn(),
}));

vi.mock('@/database/repositories/aiInfra', () => ({
  AiInfraRepos: class {
    getAiProviderModelList = mocks.getAiProviderModelList;
  },
}));

vi.mock('@/server/globalConfig', () => ({
  getServerGlobalConfig: mocks.getServerGlobalConfig,
}));

const db = {} as LobeChatDatabase;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getServerGlobalConfig.mockResolvedValue({ aiProvider: {} });
  mocks.getAiProviderModelList.mockImplementation(async (provider: string) => {
    if (provider === 'embeddings') return [{ id: 'embedding', type: 'embedding' }];
    return [
      { abilities: { vision: true }, id: 'image-reader', type: 'chat' },
      { id: 'text-only', type: 'chat' },
    ];
  });
});

it("validates the selected model within each role's own provider catalog", async () => {
  await validateServiceModelRoles(db, 'user', {
    auditor: { model: 'image-reader', provider: 'chat' },
    embedding: { model: 'embedding', provider: 'embeddings' },
    flash: { model: 'text-only', provider: 'chat' },
  });

  expect(mocks.getAiProviderModelList.mock.calls).toEqual([['chat'], ['embeddings']]);
});

it('rejects a text-only Auditor and a chat model in the Embedding role', async () => {
  await expect(
    validateServiceModelRoles(db, 'user', {
      auditor: { model: 'text-only', provider: 'chat' },
    }),
  ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  await expect(
    validateServiceModelRoles(db, 'user', {
      embedding: { model: 'text-only', provider: 'chat' },
    }),
  ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
});

it('can save defaults without loading a provider catalog', async () => {
  await validateServiceModelRoles(db, 'user', {
    auditor: null,
    embedding: null,
    executor: null,
    flash: null,
    orchestrator: null,
  });
  expect(mocks.getServerGlobalConfig).not.toHaveBeenCalled();
  expect(mocks.getAiProviderModelList).not.toHaveBeenCalled();
});
