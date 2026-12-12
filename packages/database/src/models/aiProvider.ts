import type {
  AiProviderDetailItem,
  AiProviderListItem,
  AiProviderRuntimeConfig,
  CreateAiProviderParams,
  UpdateAiProviderConfigParams,
} from '@lobechat/types';
import { and, asc, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { isEmpty } from 'es-toolkit/compat';
import { ModelProvider } from 'model-bank';
import { DEFAULT_MODEL_PROVIDER_LIST } from 'model-bank/modelProviders';

import { merge } from '@/utils/merge';

import type { AiProviderSelectItem } from '../schemas';
import { aiModels, aiProviders } from '../schemas';
import type { LobeChatDatabase } from '../types';
import { buildWorkspacePayload, buildWorkspaceWhere } from '../utils/workspace';

type DecryptUserKeyVaults = (encryptKeyVaultsStr: string | null) => Promise<any>;

type EncryptUserKeyVaults = (keyVaults: string) => Promise<string>;

export class AiProviderModel {
  private userId: string | null;
  private workspaceId?: string;
  private db: LobeChatDatabase;

  constructor(db: LobeChatDatabase, userId: string | null, workspaceId?: string) {
    this.userId = userId;
    this.workspaceId = userId === null ? undefined : workspaceId;
    this.db = db;
  }

  private scopeWhere = () =>
    this.userId === null
      ? and(isNull(aiProviders.userId), isNull(aiProviders.workspaceId))
      : buildWorkspaceWhere({ userId: this.userId, workspaceId: this.workspaceId }, aiProviders);

  private modelScopeWhere = () =>
    this.userId === null
      ? and(isNull(aiModels.userId), isNull(aiModels.workspaceId))
      : buildWorkspaceWhere({ userId: this.userId, workspaceId: this.workspaceId }, aiModels);

  private values<T extends object>(base: T) {
    return this.userId === null
      ? { ...base, userId: null, workspaceId: null }
      : buildWorkspacePayload({ userId: this.userId, workspaceId: this.workspaceId }, base);
  }

  private conflictTarget() {
    if (this.userId === null)
      return {
        target: [aiProviders.id],
        targetWhere: and(isNull(aiProviders.userId), isNull(aiProviders.workspaceId)),
      };
    return this.workspaceId
      ? {
          target: [aiProviders.id, aiProviders.userId, aiProviders.workspaceId],
          targetWhere: isNotNull(aiProviders.workspaceId),
        }
      : {
          target: [aiProviders.id, aiProviders.userId],
          targetWhere: isNull(aiProviders.workspaceId),
        };
  }

  create = async (
    { keyVaults: userKey, ...params }: CreateAiProviderParams,
    encryptor?: EncryptUserKeyVaults,
  ) => {
    const defaultSerialize = (s: string) => s;
    const encrypt = encryptor ?? defaultSerialize;
    const keyVaults = await encrypt(JSON.stringify(userKey));

    const [result] = await this.db
      .insert(aiProviders)
      .values(
        this.values({
          ...params,
          // each new ai provider we will set it to enabled by default
          enabled: true,
          keyVaults,
        }),
      )
      .returning();

    return result;
  };

  delete = async (id: string) => {
    return this.db.transaction(async (trx) => {
      // 1. delete all models of the provider
      await trx.delete(aiModels).where(and(eq(aiModels.providerId, id), this.modelScopeWhere()));

      // 2. delete the provider
      await trx.delete(aiProviders).where(and(eq(aiProviders.id, id), this.scopeWhere()));
    });
  };

  deleteAll = async () => {
    return this.db.delete(aiProviders).where(this.scopeWhere());
  };

  query = async () => {
    return this.db.query.aiProviders.findMany({
      orderBy: [desc(aiProviders.updatedAt)],
      where: this.scopeWhere(),
    });
  };

  getAiProviderList = async (): Promise<AiProviderListItem[]> => {
    const result = await this.db
      .select({
        description: aiProviders.description,
        enabled: aiProviders.enabled,
        id: aiProviders.id,
        logo: aiProviders.logo,
        name: aiProviders.name,
        sort: aiProviders.sort,
        source: aiProviders.source,
      })
      .from(aiProviders)
      .where(this.scopeWhere())
      .orderBy(asc(aiProviders.sort), desc(aiProviders.updatedAt));

    return result as AiProviderListItem[];
  };

  findById = async (id: string) => {
    return this.db.query.aiProviders.findFirst({
      where: and(eq(aiProviders.id, id), this.scopeWhere()),
    });
  };

  update = async (id: string, value: Partial<AiProviderSelectItem>) => {
    return this.db
      .update(aiProviders)
      .set({ ...value, updatedAt: new Date() })
      .where(and(eq(aiProviders.id, id), this.scopeWhere()));
  };

  updateConfig = async (
    id: string,
    value: UpdateAiProviderConfigParams,
    encryptor?: EncryptUserKeyVaults,
    decryptor?: DecryptUserKeyVaults,
  ) => {
    const defaultSerialize = (s: string) => s;
    const encrypt = encryptor ?? defaultSerialize;
    const decrypt = decryptor ?? JSON.parse;

    // Merge keyVaults with existing values to preserve OAuth tokens
    // when updating from form values that don't include them.
    // The merge seeds from the workspace-scoped row on purpose: provider
    // vaults are workspace-shared and config writes are owner-gated at the
    // router, so a second owner editing the shared provider must still
    // preserve the hidden fields of a row created by another workspace member.
    let mergedKeyVaults = value.keyVaults || {};

    const existing = await this.db.query.aiProviders.findFirst({
      where: and(eq(aiProviders.id, id), this.scopeWhere()),
    });
    if (existing?.keyVaults) {
      try {
        const existingKeyVaults = await decrypt(existing.keyVaults);
        // Merge: new values override existing, but preserve fields not in new values
        mergedKeyVaults = { ...existingKeyVaults, ...value.keyVaults };
      } catch {
        // Ignore decryption errors, use new values only
      }
    }

    const keyVaults = await encrypt(JSON.stringify(mergedKeyVaults));

    const commonFields = {
      checkModel: value.checkModel,
      config: value.config,
      fetchOnClient: value.fetchOnClient,
      keyVaults,
    };

    return this.db
      .insert(aiProviders)
      .values(this.values({ ...commonFields, id, source: this.getProviderSource(id) }))
      .onConflictDoUpdate({
        set: commonFields,
        ...this.conflictTarget(),
      });
  };

  toggleProviderEnabled = async (id: string, enabled: boolean, sort: number | null = null) => {
    await this.db
      .insert(aiProviders)
      .values(
        this.values({
          enabled,
          id,
          sort,
          source: this.getProviderSource(id),
          updatedAt: new Date(),
        }),
      )
      .onConflictDoUpdate({
        set: { enabled, sort },
        ...this.conflictTarget(),
      });
  };

  updateOrder = async (sortMap: { id: string; sort: number }[]) => {
    const order = new Map(sortMap.map(({ id, sort }) => [id, sort]));
    if (!order.size) return;
    const updatedAt = new Date();
    await this.db
      .insert(aiProviders)
      .values(
        Array.from(order, ([id, sort]) =>
          this.values({ enabled: true, id, sort, source: this.getProviderSource(id), updatedAt }),
        ),
      )
      .onConflictDoUpdate({
        set: { sort: sql`excluded.sort`, updatedAt },
        ...this.conflictTarget(),
      });
  };

  getAiProviderById = async (
    id: string,
    decryptor?: DecryptUserKeyVaults,
  ): Promise<AiProviderDetailItem | undefined> => {
    const query = this.db
      .select({
        checkModel: aiProviders.checkModel,
        config: aiProviders.config,
        description: aiProviders.description,
        enabled: aiProviders.enabled,
        fetchOnClient: aiProviders.fetchOnClient,
        id: aiProviders.id,
        keyVaults: aiProviders.keyVaults,
        logo: aiProviders.logo,
        name: aiProviders.name,
        settings: aiProviders.settings,
        source: aiProviders.source,
      })
      .from(aiProviders)
      .where(and(eq(aiProviders.id, id), this.scopeWhere()))
      .limit(1);

    const [result] = await query;

    if (!result) {
      // if the provider is builtin but not init, we will insert it to the db
      if (this.isBuiltInProvider(id)) {
        await this.db
          .insert(aiProviders)
          .values(this.values({ id, source: 'builtin' }))
          .onConflictDoNothing();

        const resultAgain = await query;

        return { ...resultAgain[0] } as unknown as AiProviderDetailItem;
      }

      return;
    }

    const decrypt = decryptor ?? JSON.parse;

    let keyVaults = {};

    if (!!result.keyVaults) {
      try {
        keyVaults = await decrypt(result.keyVaults);
      } catch {
        /* empty */
      }
    }

    return {
      ...result,
      fetchOnClient: typeof result.fetchOnClient === 'boolean' ? result.fetchOnClient : undefined,
      keyVaults,
      settings: isEmpty(result.settings) ? undefined : result.settings,
    } as AiProviderDetailItem;
  };

  getAiProviderRuntimeConfig = async (decryptor?: DecryptUserKeyVaults) => {
    const result = await this.db
      .select({
        config: aiProviders.config,
        fetchOnClient: aiProviders.fetchOnClient,
        id: aiProviders.id,
        keyVaults: aiProviders.keyVaults,
        settings: aiProviders.settings,
      })
      .from(aiProviders)
      .where(this.scopeWhere());

    const decrypt = decryptor ?? JSON.parse;
    const runtimeConfig: Record<string, AiProviderRuntimeConfig> = {};

    for (const item of result) {
      const builtin = DEFAULT_MODEL_PROVIDER_LIST.find((provider) => provider.id === item.id);

      const userSettings = item.settings || {};

      let keyVaults = {};
      if (!!item.keyVaults) {
        try {
          keyVaults = await decrypt(item.keyVaults);
        } catch {
          /* empty */
        }
      }

      runtimeConfig[item.id] = {
        config: item.config || {},
        fetchOnClient: typeof item.fetchOnClient === 'boolean' ? item.fetchOnClient : undefined,
        keyVaults,
        settings: !!builtin ? merge(builtin.settings, userSettings) : userSettings,
      };
    }

    return runtimeConfig;
  };

  private isBuiltInProvider = (id: string) => Object.values(ModelProvider).includes(id as any);

  private getProviderSource = (id: string): 'builtin' | 'custom' =>
    this.isBuiltInProvider(id) ? 'builtin' : 'custom';
}
