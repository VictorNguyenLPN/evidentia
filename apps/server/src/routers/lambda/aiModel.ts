import { TRPCError } from '@trpc/server';
import {
  AiModelReasoningConfigWriteSchema,
  type AiModelSettingsWrite,
  AiModelSettingsWriteSchema,
  AiModelTypeSchema,
  type AiProviderModelListItem,
  CreateAiModelSchema,
  migrateModelSettings,
  providerCardDeclaresEffort,
  ToggleAiModelEnableSchema,
  translateLegacyModelSettings,
  translateLegacyReasoningConfig,
  UpdateAiModelSchema,
} from 'model-bank';
import { z } from 'zod';

import { wsCompatProcedure } from '@/business/server/trpc-middlewares/workspaceAuth';
import { AiModelModel } from '@/database/models/aiModel';
import { authedProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
import { withAdminAiChange } from '@/server/services/admin/aiChanges';
import { requireSystemAdmin } from '@/server/services/admin/authorization';
import {
  getManagedAiInfra,
  getManagedModelCatalog,
  MANAGED_PROVIDER_ID,
} from '@/server/services/managedAi';

/**
 * Released clients still send the legacy effort extend params in model
 * settings; these schemas accept them and the procedures move them to
 * `settings.reasoningEffort` before saving.
 */
const CreateAiModelWriteSchema = CreateAiModelSchema.extend({
  settings: AiModelSettingsWriteSchema.optional(),
});
const UpdateAiModelWriteSchema = UpdateAiModelSchema.extend({
  settings: AiModelSettingsWriteSchema.optional(),
});

/** Moves legacy effort extend params of a written `settings` to the new spec. */
const withCurrentSettings = <T extends { settings?: AiModelSettingsWrite }>(
  { settings, ...rest }: T,
  providerId: string,
  id: string,
) => {
  if (!settings) return rest;
  const cardDeclaresEffort = providerCardDeclaresEffort(providerId, id);
  return { ...rest, settings: translateLegacyModelSettings(settings, { cardDeclaresEffort }) };
};

const AI_MODEL_UNIQUE_CONSTRAINT = 'ai_models_id_provider_id_user_id_pk';

const getPostgresErrorField = (error: unknown, field: 'code' | 'constraint') => {
  let current = error;

  while (current && typeof current === 'object') {
    const value = (current as Record<string, unknown>)[field];
    if (typeof value === 'string') return value;

    current = (current as { cause?: unknown }).cause;
  }
};

const isDuplicateAiModelError = (error: unknown) =>
  getPostgresErrorField(error, 'code') === '23505' &&
  [AI_MODEL_UNIQUE_CONSTRAINT, 'ai_models_managed_id_provider_id_unique'].includes(
    getPostgresErrorField(error, 'constraint') ?? '',
  );

const throwDuplicateAiModelError = (id: string): never => {
  throw new TRPCError({
    code: 'CONFLICT',
    message: `Model "${id}" already exists`,
  });
};

const aiModelProcedure = wsCompatProcedure.use(serverDatabase);
const manageModels = authedProcedure.use(serverDatabase).use(async ({ ctx, next }) => {
  await requireSystemAdmin(ctx);
  return next({ ctx: { aiModelModel: new AiModelModel(ctx.serverDB, null) } });
});

export const aiModelRouter = router({
  batchToggleAiModels: manageModels
    .input(
      z.object({
        enabled: z.boolean(),
        id: z.string(),
        models: z.array(z.string().min(1).max(256)).max(1000),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'model.batchEnable',
          actorId: ctx.userId,
          details: { count: input.models.length, enabled: input.enabled },
          target: input.id,
        },
        (db) =>
          new AiModelModel(db, null).batchToggleAiModels(input.id, input.models, input.enabled),
        !input.enabled,
      );
    }),
  batchUpdateAiModels: manageModels
    .input(
      z.object({
        id: z.string(),
        // TODO: Complete validation schema
        models: z.array(z.any()),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const models = input.models.map((model) => {
        const settings = migrateModelSettings(model?.settings, {
          cardDeclaresEffort: providerCardDeclaresEffort(input.id, model.id),
        });
        return settings ? { ...model, settings } : model;
      });
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'model.sync',
          actorId: ctx.userId,
          details: { count: models.length },
          target: input.id,
        },
        (db) => new AiModelModel(db, null).batchUpdateAiModels(input.id, models),
        true,
      );
    }),

  // Model deletes are workspace-wide at the model layer (no per-user narrowing),
  // so they are Admin-or-higher in workspace mode, matching the provider
  // settings UI. Per-caller upserts (toggle/update/order) stay member-accessible.
  clearModelsByProvider: manageModels
    .input(z.object({ providerId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'model.clear',
          actorId: ctx.userId,
          target: input.providerId,
        },
        (db) => new AiModelModel(db, null).clearModelsByProvider(input.providerId),
        true,
      );
    }),
  clearRemoteModels: manageModels
    .input(z.object({ providerId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'model.clearRemote',
          actorId: ctx.userId,
          target: input.providerId,
        },
        (db) => new AiModelModel(db, null).clearRemoteModels(input.providerId),
        true,
      );
    }),

  createAiModel: manageModels
    .input(CreateAiModelWriteSchema)
    .mutation(async ({ input: rawInput, ctx }) => {
      const input = withCurrentSettings(rawInput, rawInput.providerId, rawInput.id);
      const existingModel = await ctx.aiModelModel.findByIdAndProvider(input.id, input.providerId);
      if (existingModel) {
        // A preference-only shell (just a saved reasoning config, hidden from
        // lists — e.g. left after clearing remote models) is not a real
        // duplicate: promote it into the custom model being created. `update`
        // upserts and shallow-merges `config`, preserving the chatConfig.
        if (!AiModelModel.isPreferenceOnlyRow(existingModel)) {
          throwDuplicateAiModelError(input.id);
        }

        // enabled defaults to true, matching the plain create() path
        // (CreateAiModelSchema carries no enabled field)
        await ctx.aiModelModel.update(input.id, input.providerId, {
          ...input,
          enabled: true,
          source: 'custom',
        });
        return input.id;
      }

      try {
        const data = await ctx.aiModelModel.create(input);

        return data?.id;
      } catch (error) {
        if (isDuplicateAiModelError(error)) throwDuplicateAiModelError(input.id);

        throw error;
      }
    }),

  getAiModelById: manageModels
    .input(z.object({ id: z.string() }))

    .query(async ({ input, ctx }) => {
      return ctx.aiModelModel.findById(input.id);
    }),

  // Personal-scope by design (workspaceId ignored): the user's default reasoning
  // params for a model instance are keyed by userId + providerId + modelId and
  // shared across workspaces. See AiModelModel.getModelReasoningConfig.
  getAiModelReasoningConfig: aiModelProcedure
    .input(z.object({ id: z.string(), providerId: z.string() }))
    .query(async ({ input, ctx }) => {
      return new AiModelModel(ctx.serverDB, ctx.userId).getModelReasoningConfig(
        input.id,
        input.providerId,
      );
    }),

  getAiProviderModelList: aiModelProcedure
    .input(
      z.object({
        enabled: z.boolean().optional(),
        id: z.string(),
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional(),
        type: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }): Promise<AiProviderModelListItem[]> => {
      const options = {
        enabled: input.enabled,
        limit: input.limit,
        offset: input.offset,
        type: input.type,
      };

      if (input.id === MANAGED_PROVIDER_ID) {
        const models = await getManagedModelCatalog(ctx.serverDB);
        const offset = input.offset ?? 0;
        return models
          .filter((model) => input.enabled !== false && (!input.type || model.type === input.type))
          .slice(offset, input.limit === undefined ? undefined : offset + input.limit)
          .map(({ parameters: _parameters, ...model }) => model);
      }
      await requireSystemAdmin(ctx);
      return (await getManagedAiInfra(ctx.serverDB)).getAiProviderModelList(input.id, options);
    }),

  removeAiModel: manageModels
    .input(z.object({ id: z.string(), providerId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'model.remove',
          actorId: ctx.userId,
          details: { model: input.id },
          target: input.providerId,
        },
        (db) => new AiModelModel(db, null).delete(input.id, input.providerId),
        true,
      );
    }),

  toggleModelEnabled: manageModels
    .input(ToggleAiModelEnableSchema)
    .mutation(async ({ input, ctx }) => {
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'model.enable',
          actorId: ctx.userId,
          details: { enabled: input.enabled, model: input.id },
          target: input.providerId,
        },
        (db) => new AiModelModel(db, null).toggleModelEnabled(input),
        !input.enabled,
      );
    }),

  updateAiModel: manageModels
    .input(
      z.object({
        id: z.string(),
        providerId: z.string(),
        value: UpdateAiModelWriteSchema,
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const value = withCurrentSettings(input.value, input.providerId, input.id);
      return withAdminAiChange(
        ctx.serverDB,
        {
          action: 'model.update',
          actorId: ctx.userId,
          details: { model: input.id },
          target: input.providerId,
        },
        (db) => new AiModelModel(db, null).update(input.id, input.providerId, value),
        true,
      );
    }),

  // Intentionally NOT gated by `ai_model:update`: this writes a personal
  // preference (scoped by userId with workspaceId NULL, see
  // AiModelModel.updateModelReasoningConfig), so workspace members without the
  // shared model-management permission must still be able to save it. Matches
  // the ungated getAiModelReasoningConfig read above.
  updateAiModelReasoningConfig: aiModelProcedure
    .input(
      z.object({
        id: z.string(),
        providerId: z.string(),
        value: AiModelReasoningConfigWriteSchema,
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const value = translateLegacyReasoningConfig(input.value, {
        model: input.id,
        provider: input.providerId,
      });
      return new AiModelModel(ctx.serverDB, ctx.userId).updateModelReasoningConfig(
        input.id,
        input.providerId,
        value,
      );
    }),

  updateAiModelOrder: manageModels
    .input(
      z.object({
        providerId: z.string(),
        sortMap: z.array(
          z.object({
            id: z.string(),
            sort: z.number(),
            type: AiModelTypeSchema.optional(),
          }),
        ),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      return ctx.aiModelModel.updateModelsOrder(input.providerId, input.sortMap);
    }),
});

export type AiModelRouter = typeof aiModelRouter;
