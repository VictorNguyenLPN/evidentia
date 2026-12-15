// @vitest-environment node
import { randomBytes, randomUUID } from 'node:crypto';

import type { LobeChatDatabase } from '@lobechat/database';
import { getTestDB } from '@lobechat/database/test-utils';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { PERSONAL_CHAT_API_ID } from '@/const/personalChatApi';
import { AiProviderModel } from '@/database/models/aiProvider';
import { aiProviders } from '@/database/schemas';
import { KeyVaultsGateKeeper } from '@/server/modules/KeyVaultsEncrypt';
import {
  cleanupTestUser,
  createTestUser,
} from '@/server/routers/lambda/__tests__/integration/setup';

import { PersonalChatApi } from '.';
import * as catalog from './catalog';

const { fetchPersonalChatModels } = catalog;

vi.mock('./catalog', async (importOriginal) => {
  const original = await importOriginal<typeof catalog>();
  return { ...original, fetchPersonalChatModels: vi.fn() };
});

describe('personal chat API storage and routing', () => {
  let db: LobeChatDatabase;
  let owner: string;
  let other: string;
  let settings: PersonalChatApi;
  const model = { id: 'chat-model', name: 'Chat model' };
  const token = 'test-personal-provider-key';
  const openai = { model: model.id, provider: 'openai' } as const;
  const google = { model: model.id, provider: 'google' } as const;

  beforeAll(async () => {
    db = await getTestDB();
  }, 60_000);

  beforeEach(async () => {
    vi.stubEnv('KEY_VAULTS_SECRET', randomBytes(32).toString('base64'));
    vi.mocked(fetchPersonalChatModels).mockResolvedValue([model]);
    owner = await createTestUser(db);
    other = await createTestUser(db);
    settings = new PersonalChatApi(db, owner);
  });

  afterEach(async () => {
    await cleanupTestUser(db, owner);
    await cleanupTestUser(db, other);
    vi.unstubAllEnvs();
  });

  it('defaults to System API and requires a compatible saved connection before opting in', async () => {
    expect(await settings.resolveChat()).toBeNull();
    await expect(settings.setSource('personal', openai)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await settings.connect('openai', token, true);
    expect(await settings.resolveChat()).toBeNull();
    await expect(settings.connect('google', token, true)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    await expect(settings.setSource('personal', google)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    const summary = await settings.setSource('personal', openai);
    expect(summary).toEqual({
      connections: [{ hasApiKey: true, models: [model], provider: 'openai' }],
      selection: openai,
      source: 'personal',
      taskModels: {},
    });
    const encrypted = await new AiProviderModel(db, owner).findById(PERSONAL_CHAT_API_ID);
    expect(encrypted?.keyVaults).toBeTruthy();
    expect(encrypted?.keyVaults).not.toContain(token);
  });

  it('enables an unconfigured provider without requesting credentials or changing the API source', async () => {
    const fetchModels = vi.mocked(fetchPersonalChatModels).mockClear();

    expect(await settings.setConnectionEnabled('openai', true)).toMatchObject({
      connections: [{ hasApiKey: false, models: [], provider: 'openai' }],
      selection: null,
      source: 'system',
    });
    expect(fetchModels).not.toHaveBeenCalled();
    await expect(settings.refreshConnection('openai')).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
    });
    await expect(settings.setSource('personal', openai)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });

    await settings.saveApiKey('openai', token);
    expect(fetchModels).not.toHaveBeenCalled();
    await settings.refreshConnection('openai');
    await settings.setSource('personal', openai);
    await settings.setModelsEnabled('openai', [model.id], false);
    expect(await settings.getSettings()).toMatchObject({ selection: openai, source: 'personal' });
    await expect(settings.resolveChat()).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await settings.setModelsEnabled('openai', [model.id], true);
    expect(await settings.resolveChat()).toMatchObject({ model: model.id });

    const otherSettings = new PersonalChatApi(db, other);
    expect((await otherSettings.getSettings()).connections).toEqual([]);
    await settings.saveApiKey('openai', null);
    expect((await settings.getSettings()).connections).toMatchObject([
      { hasApiKey: false, models: [], provider: 'openai' },
    ]);
    await expect(settings.resolveChat()).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
  });

  it('saves the API source independently of the key and chat model', async () => {
    await settings.setConnectionEnabled('openai', true);
    expect(await settings.setSource('personal')).toMatchObject({
      selection: null,
      source: 'personal',
    });
    await expect(settings.resolveChat()).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });

    await settings.saveApiKey('openai', token);
    await settings.refreshConnection('openai');
    await settings.setSelection(openai);
    await settings.setSource('system');
    expect(await settings.setSource('personal')).toMatchObject({
      selection: openai,
      source: 'personal',
    });
    expect(await settings.resolveChat()).toMatchObject({ model: openai.model });
  });

  it('accepts preset models for each role before setup, then calls only the selected provider', async () => {
    const chat = { model: 'gpt-4o', provider: 'openai' } as const;
    const flash = { model: 'openai/gpt-oss-20b', provider: 'groq' } as const;
    const embedding = { model: 'text-embedding-3-small', provider: 'openai' } as const;
    const decision = { model: 'typesafe/jev-1.13', provider: 'openrouter' } as const;
    await settings.setSource('personal');
    await Promise.all([
      settings.setRoleModel('llm', chat),
      settings.setRoleModel('flash', flash),
      settings.setRoleModel('embedding', embedding),
      settings.setRoleModel('decision', decision),
    ]);
    expect(await settings.getSettings()).toMatchObject({
      connections: [],
      selection: chat,
      source: 'personal',
      taskModels: { decision, embedding, flash },
    });
    await expect(settings.setRoleModel('embedding', chat)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await expect(
      settings.setRoleModel('flash', { ...flash, provider: 'anthropic' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(settings.resolveTask('flash')).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
    });
    await settings.setConnectionEnabled('openai', true);
    await settings.saveApiKey('openai', token);
    await expect(settings.resolveChat()).resolves.toMatchObject({ model: chat.model });
    await expect(settings.resolveTask('flash')).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
    });
    const route = (await settings.resolveTask('embedding'))!;
    expect(route).toMatchObject({ model: embedding.model, vendor: 'openai' });
    const otherSettings = new PersonalChatApi(db, other);
    await expect(
      otherSettings.getTaskConnectionForRoute('embedding', route.provider, route.model),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await expect(
      settings.getTaskConnectionForRoute('embedding', route.provider, route.model),
    ).resolves.toEqual({ apiKey: token, provider: 'openai' });
    await settings.setSource('system');
    await expect(settings.resolveTask('embedding')).resolves.toBeNull();
    await expect(
      settings.getTaskConnectionForRoute('embedding', route.provider, route.model),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await settings.setSource('personal');
    await settings.setRoleModel('embedding', null);
    await expect(settings.resolveTask('embedding')).resolves.toBeNull();
  });

  it('manages custom models independently of credentials and the selected model', async () => {
    const custom = { id: 'custom-chat', name: 'Custom chat model' };
    const next = await settings.addModel('google', custom);
    expect(next.connections).toMatchObject([
      { customModels: [custom], hasApiKey: false, provider: 'google' },
    ]);
    await expect(settings.addModel('google', custom)).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    await settings.updateCustomModel('google', { ...custom, name: 'Renamed model' });
    await settings.removeCustomModel('google', custom.id);
    expect((await settings.getSettings()).connections).toMatchObject([
      { customModels: [], provider: 'google' },
    ]);
  });

  it('honors the selected provider for duplicate models and pins its key revision to the owner', async () => {
    await settings.connect('openai', token, false);
    await settings.connect('google', 'second-key', false);
    await settings.setSource('personal', google);
    const route = (await settings.resolveChat())!;
    expect(await settings.getConnectionForRoute(route.provider, route.model)).toMatchObject({
      apiKey: 'second-key',
      provider: 'google',
    });
    const otherSettings = new PersonalChatApi(db, other);
    expect(await otherSettings.resolveChat()).toBeNull();
    await expect(
      otherSettings.getConnectionForRoute(route.provider, route.model),
    ).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
    });
    await settings.setSource('system');
    expect(await settings.resolveChat()).toBeNull();
    expect(await settings.getConnectionForRoute(route.provider, route.model)).toMatchObject({
      apiKey: 'second-key',
    });
    await settings.connect('google', 'replacement-key', false);
    await expect(settings.getConnectionForRoute(route.provider, route.model)).rejects.toMatchObject(
      {
        code: 'PRECONDITION_FAILED',
      },
    );
    await settings.setSource('personal');
    const next = (await settings.resolveChat())!;
    expect(await settings.getConnectionForRoute(next.provider, next.model)).toMatchObject({
      apiKey: 'replacement-key',
      provider: 'google',
    });
    await settings.disconnect('google');
    expect((await settings.getSettings()).selection).toEqual(google);
    await expect(settings.resolveChat()).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await settings.setSelection(openai);
    const recovered = (await settings.resolveChat())!;
    expect(await settings.getConnectionForRoute(recovered.provider, recovered.model)).toMatchObject(
      {
        apiKey: token,
        provider: 'openai',
      },
    );
  });

  it('reads old model-only preferences without guessing between two connected providers', async () => {
    const gate = await KeyVaultsGateKeeper.initWithEnvKey();
    const backup = (provider: string) => ({
      apiKey: token,
      id: randomUUID(),
      models: [model],
      provider,
    });
    const stored = {
      connections: [backup('openai')],
      model: model.id,
      source: 'personal',
    };
    await db.insert(aiProviders).values([
      {
        id: PERSONAL_CHAT_API_ID,
        keyVaults: await gate.encrypt(JSON.stringify(stored)),
        userId: owner,
      },
      {
        id: PERSONAL_CHAT_API_ID,
        keyVaults: await gate.encrypt(
          JSON.stringify({ ...stored, connections: [...stored.connections, backup('google')] }),
        ),
        userId: other,
      },
    ]);
    expect((await settings.getSettings()).selection).toEqual(openai);
    const ambiguous = new PersonalChatApi(db, other);
    expect((await ambiguous.getSettings()).selection).toBeNull();
    await expect(ambiguous.resolveChat()).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await ambiguous.disconnect('google');
    expect((await ambiguous.getSettings()).selection).toBeNull();
  });

  it('refreshes available models without replacing the key or overwriting a newer connection', async () => {
    await settings.connect('openai', token, false);
    await settings.setSource('personal', openai);
    const route = await settings.resolveChat();
    const extra = { id: 'another-model', name: 'Another model' };
    const fetchModels = vi.mocked(fetchPersonalChatModels);
    fetchModels.mockResolvedValueOnce([model, extra]);

    expect((await settings.refreshConnection('openai')).connections).toEqual([
      { hasApiKey: true, models: [model, extra], provider: 'openai' },
    ]);
    expect(fetchModels).toHaveBeenLastCalledWith('openai', token, undefined);
    expect(await settings.resolveChat()).toEqual(route);

    const started = Promise.withResolvers<void>();
    const pending = Promise.withResolvers<(typeof model)[]>();
    fetchModels.mockImplementationOnce(() => {
      started.resolve();
      return pending.promise;
    });
    const refresh = settings.refreshConnection('openai');
    await started.promise;
    await settings.connect('openai', 'replacement-key', false);
    pending.resolve([extra]);

    await expect(refresh).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await settings.getSettings()).connections).toEqual([
      { hasApiKey: true, models: [model], provider: 'openai' },
    ]);
  });

  it('pauses a provider without losing its key or routing to another provider', async () => {
    await settings.connect('openai', token, false);
    await settings.connect('google', 'another-key', false);
    await settings.setSource('personal', openai);
    const original = (await settings.resolveChat())!;

    expect(await settings.setConnectionEnabled('openai', false)).toMatchObject({
      connections: [
        { disabled: true, hasApiKey: true, models: [model], provider: 'openai' },
        { provider: 'google' },
      ],
      selection: openai,
      source: 'personal',
    });
    await expect(settings.resolveChat()).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await expect(settings.setSelection(openai)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(
      settings.getConnectionForRoute(original.provider, original.model),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    await settings.setConnectionEnabled('openai', true);
    const resumed = (await settings.resolveChat())!;
    expect(resumed).not.toEqual(original);
    expect(await settings.getConnectionForRoute(resumed.provider, resumed.model)).toMatchObject({
      apiKey: token,
    });
  });
});
