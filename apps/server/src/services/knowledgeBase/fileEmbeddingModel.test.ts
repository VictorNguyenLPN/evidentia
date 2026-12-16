// @vitest-environment node
import {
  DEFAULT_FILE_EMBEDDING_MODEL_ITEM,
  getEmbeddingModelKey,
  RECOMMENDED_SERVICE_MODELS,
} from '@lobechat/const';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UserModel } from '@/database/models/user';
import { getServerDefaultFilesConfig } from '@/server/globalConfig';
import type * as ManagedAiModule from '@/server/services/managedAi';

import { resolveFileEmbeddingModel } from './fileEmbeddingModel';

const workspace = vi.hoisted(() => ({ getSettings: vi.fn() }));
const getManagedProviderCatalog = vi.hoisted(() => vi.fn());
const readRecommendations = vi.hoisted(() => vi.fn());
vi.mock('@/database/repositories/aiInfra/serviceModelRecommendations', () => ({
  readServiceModelRecommendations: readRecommendations,
}));
vi.mock('@/server/services/managedAi', async (importOriginal) => ({
  ...(await importOriginal<typeof ManagedAiModule>()),
  getManagedProviderCatalog,
}));
vi.mock('@/database/models/workspace', () => ({
  WorkspaceModel: class {
    getSettings = workspace.getSettings;
  },
}));
vi.mock('@/database/models/user', () => ({ UserModel: vi.fn() }));
vi.mock('@/server/globalConfig', () => ({ getServerDefaultFilesConfig: vi.fn() }));

const serverDB = {} as any;

const withSettings = (systemAgent?: Record<string, unknown>) => {
  const getUserSettings = vi.fn().mockResolvedValue(systemAgent ? { systemAgent } : undefined);
  vi.mocked(UserModel).mockImplementation(function () {
    return { getUserSettings } as any;
  });
};

describe('resolveFileEmbeddingModel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readRecommendations.mockResolvedValue({});
    getManagedProviderCatalog.mockResolvedValue({ models: [], providers: [] });
    workspace.getSettings.mockResolvedValue({});
    vi.mocked(getServerDefaultFilesConfig).mockReturnValue({
      embeddingModel: { model: 'bge-m3', provider: 'ollama' },
    } as any);
  });

  it('uses the administrator recommendation with the upstream embedding key', async () => {
    const ref = { model: 'recommended-embedding', provider: 'configured-upstream' };
    withSettings();
    readRecommendations.mockResolvedValue({ embedding: ref });
    getManagedProviderCatalog.mockResolvedValue({
      models: [
        { id: ref.model, providerId: 'another-provider', type: 'embedding' },
        { id: ref.model, providerId: ref.provider, type: 'embedding' },
      ],
    });

    await expect(resolveFileEmbeddingModel(serverDB, 'member')).resolves.toEqual({
      ...ref,
      key: getEmbeddingModelKey(ref),
      legacy: false,
    });
  });

  it('uses the model picked in Service Model over DEFAULT_FILES_CONFIG', async () => {
    withSettings({ fileEmbedding: { model: 'text-embedding-3-large', provider: 'azure' } });

    await expect(resolveFileEmbeddingModel(serverDB, 'user-1')).resolves.toMatchObject({
      model: 'text-embedding-3-large',
      provider: 'azure',
    });
    expect(UserModel).toHaveBeenCalledWith(serverDB, 'user-1');
  });

  it('does not parse DEFAULT_FILES_CONFIG when the user picked a model', async () => {
    withSettings({ fileEmbedding: { model: 'text-embedding-3-large', provider: 'azure' } });
    vi.mocked(getServerDefaultFilesConfig).mockImplementation(() => {
      throw new Error('Invalid environment variable format.');
    });

    await expect(resolveFileEmbeddingModel(serverDB, 'user-1')).resolves.toMatchObject({
      model: 'text-embedding-3-large',
      provider: 'azure',
    });
  });

  it('runs DEFAULT_FILES_CONFIG when nothing is picked, as before the setting existed', async () => {
    withSettings({ topic: { model: 'gpt-4o-mini', provider: 'openai' } });

    await expect(resolveFileEmbeddingModel(serverDB, 'user-1')).resolves.toMatchObject({
      model: 'bge-m3',
      provider: 'ollama',
    });
  });

  it('uses the same default for two members of a workspace with different personal picks', async () => {
    withSettings({ fileEmbedding: { model: 'text-embedding-3-large', provider: 'azure' } });
    const indexingModel = await resolveFileEmbeddingModel(serverDB, 'uploader', 'workspace-1');

    withSettings({ fileEmbedding: { model: 'text-embedding-3-small', provider: 'openai' } });
    const searchModel = await resolveFileEmbeddingModel(serverDB, 'searcher', 'workspace-1');

    expect(indexingModel).toMatchObject({ model: 'bge-m3', provider: 'ollama' });
    expect(searchModel).toEqual(indexingModel);
  });

  it('prefers one shared workspace role and assigns a provider-specific key', async () => {
    const ref = { model: 'team-embedding', provider: 'team-provider' };
    withSettings({ roles: { embedding: { model: 'personal', provider: 'google' } } });
    workspace.getSettings.mockResolvedValue({ serviceModelRoles: { embedding: ref } });

    const result = await resolveFileEmbeddingModel(serverDB, 'uploader', 'workspace-1');
    expect(result).toEqual({ ...ref, key: getEmbeddingModelKey(ref), legacy: false });
    expect(UserModel).not.toHaveBeenCalled();
  });

  it('uses OpenRouter on an explicit reset even when a deployment legacy model exists', async () => {
    withSettings({ roles: { embedding: null } });
    await expect(resolveFileEmbeddingModel(serverDB, 'user-1')).resolves.toMatchObject({
      ...RECOMMENDED_SERVICE_MODELS.embedding,
      legacy: false,
    });
  });

  it('keeps the embedding key tied to the managed upstream that creates those vectors', async () => {
    withSettings({ roles: { embedding: { model: 'managed-embedding', provider: 'evidentia' } } });
    getManagedProviderCatalog.mockResolvedValue({
      models: [{ id: 'managed-embedding', providerId: 'configured-upstream', type: 'embedding' }],
    });
    const ref = { model: 'managed-embedding', provider: 'configured-upstream' };
    await expect(resolveFileEmbeddingModel(serverDB, 'member')).resolves.toEqual({
      ...ref,
      key: getEmbeddingModelKey(ref),
      legacy: false,
    });
  });

  it('ignores a half-set pick', async () => {
    withSettings({ fileEmbedding: { model: 'text-embedding-3-large' } });

    await expect(resolveFileEmbeddingModel(serverDB, 'user-1')).resolves.toMatchObject({
      model: 'bge-m3',
      provider: 'ollama',
    });
  });

  it('falls back to the code default without settings or an embedding_model entry', async () => {
    withSettings();
    vi.mocked(getServerDefaultFilesConfig).mockReturnValue({ queryMode: 'full_text' } as any);

    await expect(resolveFileEmbeddingModel(serverDB, 'user-1')).resolves.toMatchObject(
      DEFAULT_FILE_EMBEDDING_MODEL_ITEM,
    );
  });

  it('keeps failing on an invalid DEFAULT_FILES_CONFIG when nothing is picked', async () => {
    withSettings();
    vi.mocked(getServerDefaultFilesConfig).mockImplementation(() => {
      throw new Error('Invalid environment variable format.');
    });

    await expect(resolveFileEmbeddingModel(serverDB, 'user-1')).rejects.toThrow(
      'Invalid environment variable format.',
    );
  });
});
