// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';
import type * as ManagedAiModule from '@/server/services/managedAi';

import {
  getActiveServiceModelRecommendations,
  getServiceModelRecommendationSettings,
  resolveConfiguredServiceModel,
  resolveScopedServiceModel,
  setServiceModelRecommendation,
  validateServiceModelRoles,
} from './serviceModels';

const { getManagedProviderCatalog, getUserSettings, readRecommendations, writeRecommendation } =
  vi.hoisted(() => ({
    getManagedProviderCatalog: vi.fn(),
    getUserSettings: vi.fn(),
    readRecommendations: vi.fn(),
    writeRecommendation: vi.fn(),
  }));
vi.mock('@/server/services/managedAi', async (importOriginal) => ({
  ...(await importOriginal<typeof ManagedAiModule>()),
  getManagedProviderCatalog,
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
const google = { model: 'structured', provider: 'google' };
const openrouter = { ...google, provider: 'openrouter' };

beforeEach(() => {
  getUserSettings.mockReset().mockResolvedValue(undefined);
  readRecommendations.mockReset().mockResolvedValue({});
  writeRecommendation.mockReset().mockResolvedValue(undefined);
  getManagedProviderCatalog.mockReset().mockResolvedValue({
    models: [
      { abilities: { vision: true }, id: 'image-reader', providerId: 'google', type: 'chat' },
      {
        abilities: { structuredOutput: true },
        id: google.model,
        providerId: openrouter.provider,
        type: 'chat',
      },
      {
        abilities: { structuredOutput: true },
        id: google.model,
        providerId: google.provider,
        type: 'chat',
      },
      { id: 'native-decision', providerId: 'openrouter', type: 'decision' },
      { id: 'text-only', providerId: 'google', type: 'chat' },
      { id: 'embedding', providerId: 'google', type: 'embedding' },
    ],
    providers: [
      { id: 'openrouter', name: 'OpenRouter' },
      { id: 'google', name: 'Google' },
    ],
  });
});

it('follows the exact administrator pair and respects an explicit override for the same model', async () => {
  readRecommendations.mockResolvedValue({ llm: google });
  await expect(resolveScopedServiceModel(db, 'member', 'llm')).resolves.toEqual(google);

  getUserSettings.mockResolvedValueOnce({ systemAgent: { roles: { llm: null } } });
  await expect(resolveScopedServiceModel(db, 'member', 'llm')).resolves.toEqual(google);

  getUserSettings.mockResolvedValueOnce({ systemAgent: { roles: { llm: openrouter } } });
  await expect(resolveScopedServiceModel(db, 'member', 'llm')).resolves.toEqual(openrouter);
});

it('preserves an unavailable saved pair even when the same model exists at another provider', async () => {
  const unavailable = { model: google.model, provider: 'disabled-provider' };
  readRecommendations.mockResolvedValue({ llm: unavailable });
  await expect(getActiveServiceModelRecommendations(db)).resolves.toEqual({ llm: unavailable });
  await expect(resolveScopedServiceModel(db, 'member', 'llm')).resolves.toEqual(unavailable);
});

it('chooses an enabled decision-capable model when the saved decision model is unavailable', async () => {
  readRecommendations.mockResolvedValue({
    decision: { model: 'disabled-model', provider: 'openrouter' },
  });

  await expect(resolveConfiguredServiceModel(db, 'member', 'decision')).resolves.toEqual({
    model: 'native-decision',
    provider: 'openrouter',
  });
  expect(writeRecommendation).not.toHaveBeenCalled();
});

it('resolves a model-only selection in provider order', async () => {
  const ambiguous = { ...google, provider: 'evidentia' };
  const unambiguous = { model: 'text-only', provider: 'evidentia' };
  readRecommendations.mockResolvedValue({ flash: unambiguous, llm: ambiguous });
  await expect(getActiveServiceModelRecommendations(db)).resolves.toEqual({
    flash: { ...unambiguous, provider: 'google' },
    llm: openrouter,
  });
  await expect(resolveScopedServiceModel(db, 'member', 'llm')).resolves.toEqual(openrouter);
  await expect(validateServiceModelRoles(db, { llm: ambiguous })).resolves.toEqual({
    llm: ambiguous,
  });
  await expect(validateServiceModelRoles(db, { flash: unambiguous })).resolves.toEqual({
    flash: unambiguous,
  });
});

it('lists independently selectable providers for the same service model', async () => {
  readRecommendations.mockResolvedValue({ decision: google });
  const { roles } = await getServiceModelRecommendationSettings(db);
  expect(roles.find(({ role }) => role === 'decision')).toMatchObject({
    options: expect.arrayContaining([
      { ...google, name: google.model, providerName: 'Google' },
      { ...openrouter, name: openrouter.model, providerName: 'OpenRouter' },
    ]),
    selection: google,
  });
});

it('validates before saving an exact administrator pair and supports resetting', async () => {
  await expect(
    setServiceModelRecommendation(db, 'decision', { ...google, model: 'text-only' }),
  ).rejects.toMatchObject({
    code: 'BAD_REQUEST',
  });
  expect(writeRecommendation).not.toHaveBeenCalled();

  await setServiceModelRecommendation(db, 'decision', google);
  expect(writeRecommendation).toHaveBeenLastCalledWith(db, 'decision', google);

  getManagedProviderCatalog.mockClear();
  await setServiceModelRecommendation(db, 'decision', null);
  expect(writeRecommendation).toHaveBeenLastCalledWith(db, 'decision', null);
  expect(getManagedProviderCatalog).not.toHaveBeenCalled();
});

it('validates each role and stores only the selected model', async () => {
  const choices = {
    auditor: { model: 'image-reader', provider: 'google' },
    decision: { model: 'native-decision', provider: 'openrouter' },
    embedding: { model: 'embedding', provider: 'google' },
    llm: google,
  };
  await expect(validateServiceModelRoles(db, choices)).resolves.toEqual(
    Object.fromEntries(
      Object.entries(choices).map(([role, { model }]) => [role, { model, provider: 'evidentia' }]),
    ),
  );
  expect(getManagedProviderCatalog).toHaveBeenCalledExactlyOnceWith(db);
});

it.each([
  ['auditor', 'text-only', 'google'],
  ['decision', 'text-only', 'google'],
  ['embedding', 'text-only', 'google'],
  ['flash', 'disabled-model', 'google'],
] as const)('rejects unavailable pairs for %s', async (role, model, provider) => {
  await expect(
    validateServiceModelRoles(db, { [role]: { model, provider } }),
  ).rejects.toMatchObject({
    code: 'BAD_REQUEST',
  });
});

it('can reset preferences without loading the catalog', async () => {
  await expect(validateServiceModelRoles(db, { decision: null, embedding: null })).resolves.toEqual(
    {
      decision: null,
      embedding: null,
    },
  );
  expect(getManagedProviderCatalog).not.toHaveBeenCalled();
});
