import { randomUUID } from 'node:crypto';

import { EVIDENTIA_SERVICE_MODEL_ROLES } from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { eq, isNull } from 'drizzle-orm';
import { z } from 'zod';

import type {
  ChatApiSource,
  PersonalChatProvider,
  PersonalChatSelection,
  PersonalModelRole,
  PersonalTaskRole,
} from '@/const/personalChatApi';
import { PERSONAL_CHAT_API_ID, PERSONAL_CHAT_ROUTE_PREFIX } from '@/const/personalChatApi';
import { getPersonalBuiltinCatalog, personalModelSupportsRole } from '@/const/personalModelCatalog';
import { AiProviderModel } from '@/database/models/aiProvider';
import { aiProviders, users } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { KeyVaultsGateKeeper } from '@/server/modules/KeyVaultsEncrypt';

import {
  customModelSchema,
  fetchPersonalChatModels,
  isBuiltinPersonalModel,
  modelSchema,
  providerSchema,
  selectionSchema,
} from './catalog';

const connectionSchema = z.object({
  apiKey: z.string().min(1).optional(),
  customModels: z.array(customModelSchema).optional(),
  disabled: z.boolean().optional(),
  enableResponseApi: z.boolean().optional(),
  id: z.uuid(),
  modelOverrides: z.array(z.object({ enabled: z.boolean(), id: z.string().max(150) })).optional(),
  models: z.array(modelSchema),
  provider: providerSchema,
});
const settingsSchema = z.object({
  connections: z.array(connectionSchema),
  selection: selectionSchema.nullable(),
  source: z.enum(['system', 'personal']),
  taskModels: z.partialRecord(z.enum(['flash', 'embedding', 'decision']), selectionSchema),
});
type Settings = z.infer<typeof settingsSchema>;
type Connection = z.infer<typeof connectionSchema>;
const storedSettingsSchema = settingsSchema.extend({
  model: z.string().nullish(),
  selection: selectionSchema.nullable().optional(),
  taskModels: settingsSchema.shape.taskModels.default({}),
});
const defaultSettings: Settings = {
  connections: [],
  selection: null,
  source: 'system',
  taskModels: {},
};

export const personalModelRoleSchema = z.enum(EVIDENTIA_SERVICE_MODEL_ROLES);

const supportsModel = (
  provider: PersonalChatProvider,
  model: string,
  role: PersonalModelRole,
  connection?: Connection,
  allowDraft = false,
) => {
  if (connection?.modelOverrides?.some(({ id, enabled }) => id === model && !enabled)) return false;
  const builtin = getPersonalBuiltinCatalog(provider).find(({ id }) => id === model);
  if (builtin) return personalModelSupportsRole(builtin, role);
  return (
    (role === 'llm' || role === 'flash') &&
    (!!connection?.models.some(({ id }) => id === model) ||
      (allowDraft && !!connection?.customModels?.some(({ id }) => id === model)))
  );
};

const hasEnabledModel = (connection: Connection, model: string, role: PersonalModelRole) =>
  !!connection.apiKey &&
  !connection.disabled &&
  supportsModel(connection.provider, model, role, connection);

const findConnection = (
  { connections }: Settings,
  selection: PersonalChatSelection | null,
  role: PersonalModelRole = 'llm',
) =>
  selection &&
  connections.find(
    (connection) =>
      connection.provider === selection.provider &&
      hasEnabledModel(connection, selection.model, role),
  );

const readStoredSettings = (value: unknown): Settings => {
  const { model, selection, ...settings } = storedSettingsSchema.parse(value);
  if (selection !== undefined || !model) return { ...settings, selection: selection ?? null };
  // Old settings saved only a model. Preserve it when it identifies one account connection.
  const candidates = settings.connections.filter(({ models }) =>
    models.some(({ id }) => id === model),
  );
  return {
    ...settings,
    selection: candidates.length === 1 ? { model, provider: candidates[0].provider } : null,
  };
};

export class PersonalChatApi {
  constructor(
    private readonly db: LobeChatDatabase,
    private readonly userId: string,
  ) {}

  private async read(db = this.db): Promise<Settings> {
    const row = await new AiProviderModel(db, this.userId).findById(PERSONAL_CHAT_API_ID);
    if (!row) return defaultSettings;
    const gate = await KeyVaultsGateKeeper.initWithEnvKey();
    const { plaintext, wasAuthentic } = await gate.decrypt(row.keyVaults ?? '');
    if (!wasAuthentic) throw new Error('Personal API settings cannot be decrypted.');
    return readStoredSettings(JSON.parse(plaintext));
  }

  private async change(update: (settings: Settings) => Settings) {
    return this.db.transaction(async (tx) => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, this.userId)).for('update');
      const settings = update(await this.read(tx));
      const gate = await KeyVaultsGateKeeper.initWithEnvKey();
      const keyVaults = await gate.encrypt(JSON.stringify(settings));
      await tx
        .insert(aiProviders)
        .values({ id: PERSONAL_CHAT_API_ID, keyVaults, source: 'custom', userId: this.userId })
        .onConflictDoUpdate({
          set: { keyVaults, updatedAt: new Date() },
          target: [aiProviders.id, aiProviders.userId],
          targetWhere: isNull(aiProviders.workspaceId),
        });
      return this.publicSettings(settings);
    });
  }

  private publicSettings({ connections, selection, source, taskModels }: Settings) {
    return {
      connections: connections.map(
        ({
          apiKey,
          customModels,
          disabled,
          enableResponseApi,
          modelOverrides,
          models,
          provider,
        }) => ({
          customModels,
          disabled: disabled || undefined,
          enableResponseApi,
          hasApiKey: !!apiKey,
          modelOverrides,
          models,
          provider,
        }),
      ),
      selection,
      source,
      taskModels,
    };
  }

  async getSettings() {
    return this.publicSettings(await this.read());
  }

  async connect(provider: PersonalChatProvider, apiKey: string, onboarding: boolean) {
    const models = await fetchPersonalChatModels(provider, apiKey);
    if (!models.length) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'This key has no supported chat models.',
      });
    }
    return this.change((settings) => {
      const index = settings.connections.findIndex((item) => item.provider === provider);
      if (
        onboarding &&
        !settings.connections[index]?.apiKey &&
        settings.connections.some((item) => item.apiKey && item.provider !== provider)
      ) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Onboarding supports one provider. Manage additional providers in Settings.',
        });
      }
      const connection = {
        ...settings.connections[index],
        apiKey,
        disabled: onboarding ? undefined : settings.connections[index]?.disabled,
        id: randomUUID(),
        models,
        provider,
      };
      const connections = [...settings.connections];
      if (index < 0) connections.push(connection);
      else connections[index] = connection;
      return { ...settings, connections };
    });
  }

  disconnect(provider: PersonalChatProvider) {
    return this.change((settings) => ({
      ...settings,
      connections: settings.connections.filter((connection) => connection.provider !== provider),
    }));
  }

  setConnectionEnabled(provider: PersonalChatProvider, enabled: boolean) {
    return this.changeProvider(provider, (connection) => {
      const disabled = !enabled;
      return !!connection.disabled === disabled
        ? connection
        : { ...connection, disabled, id: randomUUID() };
    });
  }

  saveApiKey(provider: PersonalChatProvider, value: string | null) {
    const apiKey = value ?? undefined;
    return this.changeProvider(provider, (connection) =>
      connection.apiKey === apiKey
        ? connection
        : { ...connection, apiKey, id: randomUUID(), models: [] },
    );
  }

  setResponseApiEnabled(enabled: boolean) {
    return this.changeProvider('openai', (connection) => ({
      ...connection,
      enableResponseApi: enabled,
    }));
  }

  private changeProvider(
    provider: PersonalChatProvider,
    update: (connection: Connection) => Connection,
  ) {
    return this.change((settings) => {
      const connection = settings.connections.find((item) => item.provider === provider);
      const next = update(connection ?? { disabled: true, id: randomUUID(), models: [], provider });
      return {
        ...settings,
        connections: connection
          ? settings.connections.map((item) => (item.provider === provider ? next : item))
          : [...settings.connections, next],
      };
    });
  }

  setModelsEnabled(provider: PersonalChatProvider, modelIds: string[], enabled: boolean) {
    return this.changeProvider(provider, (connection) => {
      const modelOverrides = new Map(
        connection.modelOverrides?.map(({ id, enabled }) => [id, enabled]),
      );
      for (const id of modelIds) {
        if (
          !isBuiltinPersonalModel(provider, id) &&
          !connection.models.some((model) => model.id === id) &&
          !connection.customModels?.some((model) => model.id === id)
        ) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'The model does not belong to this provider.',
          });
        }
        modelOverrides.set(id, enabled);
      }
      return {
        ...connection,
        modelOverrides: Array.from(modelOverrides, ([id, enabled]) => ({ enabled, id })),
      };
    });
  }

  addModel(provider: PersonalChatProvider, model: z.infer<typeof customModelSchema>) {
    return this.changeProvider(provider, (connection) => {
      const customModels = connection.customModels ?? [];
      if (
        customModels.length >= 100 ||
        isBuiltinPersonalModel(provider, model.id) ||
        customModels.some(({ id }) => id === model.id)
      ) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'The model already exists or the custom model limit has been reached.',
        });
      }
      return { ...connection, customModels: [...customModels, model] };
    });
  }

  updateCustomModel(provider: PersonalChatProvider, model: z.infer<typeof customModelSchema>) {
    return this.changeProvider(provider, (connection) => {
      if (!connection.customModels?.some(({ id }) => id === model.id)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'The custom model no longer exists.' });
      }
      return {
        ...connection,
        customModels: connection.customModels.map((current) =>
          current.id === model.id ? model : current,
        ),
        models: connection.models.map((current) => (current.id === model.id ? model : current)),
      };
    });
  }

  removeCustomModel(provider: PersonalChatProvider, model: string) {
    return this.changeProvider(provider, (connection) => {
      if (!connection.customModels?.some(({ id }) => id === model)) return connection;
      return {
        ...connection,
        customModels: connection.customModels.filter(({ id }) => id !== model),
        modelOverrides: connection.modelOverrides?.filter(({ id }) => id !== model),
        models: connection.models.filter(({ id }) => id !== model),
      };
    });
  }

  resetModels(provider: PersonalChatProvider) {
    return this.changeProvider(provider, (connection) => ({
      ...connection,
      customModels: undefined,
      id: randomUUID(),
      modelOverrides: undefined,
      models: connection.models.filter(
        (model) => !connection.customModels?.some(({ id }) => id === model.id),
      ),
    }));
  }

  clearFetchedModels(provider: PersonalChatProvider) {
    return this.changeProvider(provider, (connection) => ({
      ...connection,
      id: randomUUID(),
      models: [],
    }));
  }

  async getCredentials(provider: PersonalChatProvider) {
    const { connections } = await this.read();
    const connection = connections.find((item) => item.provider === provider);
    if (!connection?.apiKey)
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'Save an API key for this provider first.',
      });
    return { ...connection, apiKey: connection.apiKey };
  }

  async refreshConnection(provider: PersonalChatProvider) {
    const connection = await this.getCredentials(provider);
    const models = await fetchPersonalChatModels(
      provider,
      connection.apiKey,
      connection.customModels,
    );
    const fetchedCustomIds = new Set(connection.customModels?.map(({ id }) => id));
    return this.change((settings) => {
      const current = settings.connections.find(({ id }) => id === connection.id);
      if (!current) {
        throw new TRPCError({ code: 'CONFLICT', message: 'The connection changed. Try again.' });
      }
      const customModels = new Map(current.customModels?.map((model) => [model.id, model]));
      const available = models
        .filter(({ id }) => !fetchedCustomIds.has(id) || customModels.has(id))
        .map((model) => customModels.get(model.id) ?? model);
      return {
        ...settings,
        connections: settings.connections.map((item) =>
          item.id === connection.id ? { ...item, models: available } : item,
        ),
      };
    });
  }

  async setSource(source: ChatApiSource, selection?: PersonalChatSelection) {
    if (
      source === 'system' &&
      !selection &&
      !(await new AiProviderModel(this.db, this.userId).findById(PERSONAL_CHAT_API_ID))
    ) {
      return this.publicSettings(defaultSettings);
    }
    return this.change((settings) => {
      if (source === 'system') return { ...settings, source };
      if (selection) return this.withSelection({ ...settings, source }, selection);
      return { ...settings, source };
    });
  }

  setRoleModel(role: PersonalModelRole, selection: PersonalChatSelection | null) {
    return this.change((settings) => {
      if (
        selection &&
        !supportsModel(
          selection.provider,
          selection.model,
          role,
          settings.connections.find(({ provider }) => provider === selection.provider),
          true,
        )
      )
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Choose a compatible model from this provider.',
        });

      if (role === 'llm') return { ...settings, selection };
      const taskModels = { ...settings.taskModels };
      if (selection) taskModels[role] = selection;
      else delete taskModels[role];
      return { ...settings, taskModels };
    });
  }

  setSelection(selection: PersonalChatSelection) {
    return this.change((settings) => this.withSelection(settings, selection));
  }

  private withSelection(settings: Settings, selection: PersonalChatSelection | null): Settings {
    if (!findConnection(settings, selection)?.models.some(({ id }) => id === selection?.model)) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Select a connected provider and one of its available chat models.',
      });
    }
    return { ...settings, selection };
  }

  async resolveChat() {
    const settings = await this.read();
    if (settings.source === 'system') return null;
    const { selection } = settings;
    const connection = findConnection(settings, selection);
    if (!connection || !selection) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'Choose an available personal provider and model, or switch to System API.',
      });
    }
    return { model: selection.model, provider: `${PERSONAL_CHAT_ROUTE_PREFIX}${connection.id}` };
  }

  async resolveTask(role: PersonalTaskRole) {
    const settings = await this.read();
    const selection = settings.taskModels[role];
    if (settings.source !== 'personal' || !selection) return null;
    const connection = findConnection(settings, selection, role);
    if (!connection)
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'Check the configured personal model and API key in Provider settings.',
      });
    return {
      model: selection.model,
      provider: `${PERSONAL_CHAT_ROUTE_PREFIX}${connection.id}`,
      vendor: selection.provider,
    };
  }

  async getTaskConnectionForRoute(role: PersonalTaskRole, route: string, model: string) {
    const settings = await this.read();
    const selection = settings.taskModels[role];
    const connection =
      settings.source === 'personal' && selection?.model === model
        ? findConnection(settings, selection, role)
        : undefined;
    if (!connection?.apiKey || route !== `${PERSONAL_CHAT_ROUTE_PREFIX}${connection.id}`)
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'The personal model or API key changed. Try again with the current settings.',
      });
    return {
      apiKey: connection.apiKey,
      enableResponseApi: connection.enableResponseApi,
      provider: connection.provider,
    };
  }

  async getConnectionForRoute(route: string, model: string) {
    const { connections } = await this.read();
    const id = route.slice(PERSONAL_CHAT_ROUTE_PREFIX.length);
    const connection = connections.find(
      (connection) => connection.id === id && hasEnabledModel(connection, model, 'llm'),
    );
    if (!connection?.apiKey) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message:
          'This personal API connection has changed. Start a new turn or switch to System API.',
      });
    }
    return { ...connection, apiKey: connection.apiKey };
  }
}
