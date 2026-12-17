import { isOfficialProvider, OFFICIAL_PROVIDER_DISABLE_ERROR } from '@lobechat/business-const';
import type { HeterogeneousProviderBindingRuntime } from '@lobechat/heterogeneous-agents';
import { RequestTrigger } from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { isEvidentiaModelProvider } from 'model-bank/modelProvider';
import { DEFAULT_MODEL_PROVIDER_LIST } from 'model-bank/modelProviders';
import { z } from 'zod';

import { AiModelModel } from '@/database/models/aiModel';
import { AiProviderModel } from '@/database/models/aiProvider';
import { authedProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
import { KeyVaultsGateKeeper } from '@/server/modules/KeyVaultsEncrypt';
import { initManagedProviderRuntime } from '@/server/modules/ModelRuntime';
import { withAdminAiChange } from '@/server/services/admin/aiChanges';
import { requireSystemAdmin } from '@/server/services/admin/authorization';
import {
  getManagedAiInfra,
  getManagedAiRuntimeState,
  MANAGED_PROVIDER_ID,
  setManagedProviderEnabled,
  updateManagedProviderOrder,
} from '@/server/services/managedAi';
import { type AiProviderDetailItem, type AiProviderRuntimeState } from '@/types/aiProvider';
import {
  CreateAiProviderSchema,
  UpdateAiProviderConfigSchema,
  UpdateAiProviderSchema,
} from '@/types/aiProvider';

const aiProviderProcedure = authedProcedure.use(serverDatabase);
const manageProvider = aiProviderProcedure.use(async ({ ctx, next }) => {
  await requireSystemAdmin(ctx);
  return next({
    ctx: {
      aiInfraRepos: await getManagedAiInfra(ctx.serverDB),
      aiProviderModel: new AiProviderModel(ctx.serverDB, null),
    },
  });
});

/**
 * A provider error keeps its reason under `error.message` (e.g. a device-only provider
 * checked from the CLI with no tab to run it); the type alone does not tell the user what to do.
 */
const formatConnectivityError = (error: any): string => {
  const errorType = error?.errorType || error?.type;
  const reason = typeof error?.error?.message === 'string' ? error.error.message : undefined;

  if (errorType) return reason ? `${errorType}: ${reason}` : errorType;
  if (typeof error === 'string') return error;

  return error?.message || (typeof error === 'object' ? JSON.stringify(error) : String(error));
};

export const aiProviderRouter = router({
  checkProviderConnectivity: manageProvider
    .input(
      z.object({
        id: z.string(),
        kind: z.literal('embedding').optional(),
        model: z.string().optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      // Get the provider detail to find checkModel
      const detail = await ctx.aiInfraRepos.getAiProviderDetail(
        input.id,
        KeyVaultsGateKeeper.getUserKeyVaults,
      );

      // Providers without chat models verify the key through the runtime's
      // credential check instead of a chat round-trip, unless a model is asked for.
      const checkMode =
        detail?.settings?.checkMode ??
        DEFAULT_MODEL_PROVIDER_LIST.find((card) => card.id === input.id)?.settings?.checkMode;
      if (checkMode === 'credentials' && !input.model) {
        try {
          // Credential checks call the provider from the server; they are never relayed to a device.
          const modelRuntime = await initManagedProviderRuntime(ctx.serverDB, ctx.userId, input.id);
          const result = await modelRuntime.checkCredentials();
          if (!result) {
            return { error: 'This provider does not support a credential check.', ok: false };
          }

          return { ok: true, ...result };
        } catch (error: any) {
          const errorType: string | undefined = error?.errorType || error?.type;
          return { error: formatConnectivityError(error), errorType, ok: false };
        }
      }

      const model = input.model || detail?.checkModel;
      if (!model) {
        return { error: 'No check model configured. Use --model to specify one.', ok: false };
      }

      try {
        const modelRuntime = await initManagedProviderRuntime(ctx.serverDB, ctx.userId, input.id);
        if (input.kind === 'embedding') {
          const vectors = await modelRuntime.embeddings(
            { input: ['Connection check'], model },
            { signal: AbortSignal.timeout(10_000) },
          );
          const dimensions = vectors?.[0]?.length;
          return dimensions
            ? { dimensions, model, ok: true }
            : { error: 'The provider returned no vector.', model, ok: false };
        }

        const response = await modelRuntime.chat(
          {
            messages: [{ content: 'Hi', role: 'user' }],
            model,
            stream: false,
            temperature: 0,
          },
          {
            metadata: { trigger: RequestTrigger.Api },
            signal: AbortSignal.timeout(10_000),
          },
        );

        // If we get a response without error, connectivity is ok. A relayed
        // call always streams: the device's provider error arrives as an
        // `error` event in the body rather than as the status.
        if (response.ok) {
          const body = await response.text();
          const relayedError = /^event: error\ndata: (.*)$/m.exec(body);
          if (relayedError)
            return { error: 'Provider stream returned an error.', model, ok: false };

          return { model, ok: true };
        }

        await response.body?.cancel();
        return { error: 'Provider request failed.', model, ok: false, status: response.status };
      } catch (error: any) {
        return { error: formatConnectivityError(error), model, ok: false };
      }
    }),

  createAiProvider: manageProvider
    .input(CreateAiProviderSchema)
    .mutation(async ({ input, ctx }) => {
      if (input.id === MANAGED_PROVIDER_ID) throw new TRPCError({ code: 'BAD_REQUEST' });
      const gateKeeper = await KeyVaultsGateKeeper.initWithEnvKey();
      try {
        return await withAdminAiChange(
          ctx.serverDB,
          {
            action: 'provider.create',
            actorId: ctx.userId,
            target: input.id,
          },
          async (db) =>
            (
              await new AiProviderModel(db, null).create(
                { ...input, enabled: false },
                gateKeeper.encrypt,
              )
            )?.id,
        );
      } catch (error: any) {
        const pgErrorCode = error?.cause?.cause?.code || error?.cause?.code || error?.code;
        if (pgErrorCode === '23505') {
          throw new TRPCError({
            code: 'CONFLICT',
            message: `Provider "${input.id}" already exists`,
          });
        }
        throw error;
      }
    }),

  getAiProviderById: manageProvider
    .input(z.object({ id: z.string() }))
    .query(async ({ input, ctx }): Promise<AiProviderDetailItem | undefined> => {
      const detail = await ctx.aiInfraRepos.getAiProviderDetail(
        input.id,
        KeyVaultsGateKeeper.getUserKeyVaults,
      );
      if (!detail?.id) return;
      const { baseURL, endpoint } = detail.keyVaults ?? {};
      return {
        ...detail,
        fetchOnClient: false,
        keyVaults: { ...(baseURL && { baseURL }), ...(endpoint && { endpoint }) },
      };
    }),

  getAiProviderList: manageProvider.query(async ({ ctx }) => {
    const providers = (await ctx.aiInfraRepos.getAiProviderList()).filter(isEvidentiaModelProvider);
    const modelCounts = await ctx.aiInfraRepos.getAiProviderModelCounts(
      providers.map(({ id }) => id),
    );
    return providers.map((provider) => ({
      ...provider,
      modelCounts: modelCounts.get(provider.id),
    }));
  }),

  getAiProviderRuntimeState: aiProviderProcedure
    .input(z.object({ isLogin: z.boolean().optional() }))
    .query(async ({ ctx }): Promise<AiProviderRuntimeState> => {
      const [state, modelReasoningConfigs] = await Promise.all([
        getManagedAiRuntimeState(ctx.serverDB),
        new AiModelModel(ctx.serverDB, ctx.userId).getAllModelReasoningConfigs(),
      ]);
      return { ...state, modelReasoningConfigs };
    }),

  getProviderBindingRuntime: aiProviderProcedure
    .input(z.object({ id: z.string() }))
    .mutation((): HeterogeneousProviderBindingRuntime => ({ enabled: false, enabledModels: [] })),

  removeAiProvider: manageProvider
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'provider.remove',
          actorId: ctx.userId,
          target: input.id,
        },
        (db) => new AiProviderModel(db, null).delete(input.id),
        true,
      );
    }),

  toggleProviderEnabled: manageProvider
    .input(
      z.object({
        enabled: z.boolean(),
        id: z.string(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      if (isOfficialProvider(input.id) && input.enabled === false) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: OFFICIAL_PROVIDER_DISABLE_ERROR,
        });
      }

      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'provider.enable',
          actorId: ctx.userId,
          details: { enabled: input.enabled },
          target: input.id,
        },
        (db) => setManagedProviderEnabled(db, input.id, input.enabled),
        !input.enabled,
      );
    }),

  updateAiProvider: manageProvider
    .input(
      z.object({
        id: z.string(),
        value: UpdateAiProviderSchema,
      }),
    )
    .mutation(async ({ input, ctx }) => {
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'provider.update',
          actorId: ctx.userId,
          target: input.id,
        },
        (db) => new AiProviderModel(db, null).update(input.id, input.value),
        true,
      );
    }),

  updateAiProviderConfig: manageProvider
    .input(
      z.object({
        id: z.string(),
        value: UpdateAiProviderConfigSchema,
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const gateKeeper = await KeyVaultsGateKeeper.initWithEnvKey();
      const keyVaults = { ...input.value.keyVaults };
      // Password inputs are intentionally empty on read. Omitted secrets keep their saved values.
      for (const [key, value] of Object.entries(keyVaults)) {
        if (!value && key !== 'baseURL' && key !== 'endpoint') delete keyVaults[key];
      }
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'provider.config',
          actorId: ctx.userId,
          target: input.id,
          details: {
            credentialsChanged: Object.keys(keyVaults).some(
              (key) => !['baseURL', 'endpoint'].includes(key),
            ),
          },
        },
        (db) =>
          new AiProviderModel(db, null).updateConfig(
            input.id,
            { ...input.value, fetchOnClient: false, keyVaults },
            gateKeeper.encrypt,
            KeyVaultsGateKeeper.getUserKeyVaults,
          ),
      );
    }),

  updateAiProviderOrder: manageProvider
    .input(
      z.object({
        sortMap: z.array(
          z.object({
            id: z.string(),
            sort: z.number(),
          }),
        ),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'provider.order',
          actorId: ctx.userId,
          details: {
            order: input.sortMap
              .map(({ id, sort }) => `${id}=${sort}`)
              .join(', ')
              .slice(0, 2000),
          },
          target: 'routing',
        },
        (db) => updateManagedProviderOrder(db, input.sortMap),
      );
    }),
});

export type AiProviderRouter = typeof aiProviderRouter;
