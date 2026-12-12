// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import {
  getActiveServiceModelRecommendations,
  resolveScopedServiceModel,
  setServiceModelRecommendation,
  validateServiceModelRoles,
} from './serviceModels';

const { getManagedModelCatalog, getUserSettings, readRecommendations, writeRecommendation } =
  vi.hoisted(() => ({
    getManagedModelCatalog: vi.fn(),
    getUserSettings: vi.fn(),
    readRecommendations: vi.fn(),
    writeRecommendation: vi.fn(),
  }));
vi.mock('@/server/services/managedAi', () => ({
  getManagedModelCatalog,
  MANAGED_PROVIDER_ID: 'evidentia',
}));
vi.mock('@/database/models/user', () => ({
  UserModel: class {
    getUserSettings = getUserSettings;
  },
}));
vi.mock('@/database/repositories/aiInfra/serviceModelRecommendations', () => ({
  readServiceModelRecommendations: readRecommendations,
  writeServiceModelRecommendation: writeRecommendation,
}));

const db = {} as LobeChatDatabase;

beforeEach(() => {
  getUserSettings.mockReset().mockResolvedValue(undefined);
  readRecommendations.mockReset().mockResolvedValue({});
  writeRecommendation.mockReset().mockResolvedValue(undefined);
  getManagedModelCatalog.mockReset().mockResolvedValue([
    { abilities: { vision: true }, id: 'image-reader', type: 'chat' },
    { abilities: { structuredOutput: true }, id: 'structured', type: 'chat' },
    { id: 'native-decision', type: 'decision' },
    { id: 'text-only', type: 'chat' },
    { id: 'embedding', type: 'embedding' },
  ]);
});

it('uses the saved recommendation for a missing or reset preference and preserves explicit picks', async () => {
  readRecommendations.mockResolvedValue({ llm: 'structured' });
  const recommended = { model: 'structured', provider: 'evidentia' };

  await expect(resolveScopedServiceModel(db, 'member', 'llm')).resolves.toEqual(recommended);

  getUserSettings.mockResolvedValueOnce({ systemAgent: { roles: { llm: null } } });
  await expect(resolveScopedServiceModel(db, 'member', 'llm')).resolves.toEqual(recommended);

  const explicit = { model: 'text-only', provider: 'evidentia' };
  getUserSettings.mockResolvedValueOnce({ systemAgent: { roles: { llm: explicit } } });
  await expect(resolveScopedServiceModel(db, 'member', 'llm')).resolves.toEqual(explicit);
});

it('publishes only available role-compatible recommendations', async () => {
  readRecommendations.mockResolvedValue({
    decision: 'text-only',
    embedding: 'disabled-model',
    llm: 'structured',
  });
  await expect(getActiveServiceModelRecommendations(db)).resolves.toEqual({ llm: 'structured' });
});

it('validates the catalog before saving a recommendation and allows resetting it', async () => {
  await expect(setServiceModelRecommendation(db, 'decision', 'text-only')).rejects.toMatchObject({
    code: 'BAD_REQUEST',
  });
  expect(writeRecommendation).not.toHaveBeenCalled();

  await setServiceModelRecommendation(db, 'decision', 'structured');
  expect(writeRecommendation).toHaveBeenLastCalledWith(db, 'decision', 'structured');

  getManagedModelCatalog.mockClear();
  await setServiceModelRecommendation(db, 'decision', null);
  expect(writeRecommendation).toHaveBeenLastCalledWith(db, 'decision', null);
  expect(getManagedModelCatalog).not.toHaveBeenCalled();
});

it('validates model choices against the shared catalog for the requested role', async () => {
  await validateServiceModelRoles(db, 'member', {
    auditor: { model: 'image-reader', provider: 'evidentia' },
    embedding: { model: 'embedding', provider: 'evidentia' },
    flash: { model: 'text-only', provider: 'evidentia' },
  });
  expect(getManagedModelCatalog).toHaveBeenCalledExactlyOnceWith(db);
});

it.each([
  ['auditor', 'text-only'],
  ['decision', 'text-only'],
  ['embedding', 'text-only'],
  ['flash', 'disabled-model'],
] as const)('rejects unsupported or disabled selections for %s', async (role, model) => {
  await expect(
    validateServiceModelRoles(db, 'member', { [role]: { model, provider: 'evidentia' } }),
  ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
});

it('allows native decision models and structured chat models for routing', async () => {
  for (const model of ['native-decision', 'structured']) {
    await validateServiceModelRoles(
      db,
      'member',
      {
        decision: { model, provider: 'evidentia' },
      },
      'workspace',
    );
  }
});

it('can reset preferences without loading the catalog', async () => {
  await validateServiceModelRoles(db, 'member', { decision: null, embedding: null });
  expect(getManagedModelCatalog).not.toHaveBeenCalled();
});
