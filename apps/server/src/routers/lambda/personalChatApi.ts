import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { authedProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
import { PersonalChatApi, personalModelRoleSchema } from '@/server/services/personalChatApi';
import {
  customModelSchema,
  modelIdSchema,
  providerSchema,
  selectionSchema,
} from '@/server/services/personalChatApi/catalog';
import { checkPersonalChatModel } from '@/server/services/personalChatApi/runtime';

const apiKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .regex(/^[\x21-\x7E]+$/);
const providerInput = z.object({ provider: providerSchema });

const personalProcedure = authedProcedure.use(serverDatabase).use(({ ctx, next }) => {
  if (ctx.workspaceId || ctx.oidcAuth || ctx.apiKeyScopes !== undefined) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Personal API requires a personal session.',
    });
  }
  return next({ ctx: { personalApi: new PersonalChatApi(ctx.serverDB, ctx.userId) } });
});

export const personalChatApiRouter = router({
  addModel: personalProcedure
    .input(providerInput.extend({ model: customModelSchema }))
    .mutation(({ ctx, input }) => ctx.personalApi.addModel(input.provider, input.model)),
  checkModel: personalProcedure
    .input(selectionSchema)
    .mutation(({ ctx, input }) =>
      checkPersonalChatModel(ctx.personalApi, input.provider, input.model),
    ),
  clearFetchedModels: personalProcedure
    .input(providerInput)
    .mutation(({ ctx, input }) => ctx.personalApi.clearFetchedModels(input.provider)),
  connect: personalProcedure
    .input(
      z.object({
        apiKey: apiKeySchema,
        onboarding: z.boolean().default(false),
        provider: providerSchema,
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.personalApi.connect(input.provider, input.apiKey, input.onboarding),
    ),
  disconnect: personalProcedure
    .input(z.object({ provider: providerSchema }))
    .mutation(({ ctx, input }) => ctx.personalApi.disconnect(input.provider)),
  getSettings: personalProcedure.query(({ ctx }) => ctx.personalApi.getSettings()),
  refreshConnection: personalProcedure
    .input(z.object({ provider: providerSchema }))
    .mutation(({ ctx, input }) => ctx.personalApi.refreshConnection(input.provider)),
  removeCustomModel: personalProcedure
    .input(selectionSchema)
    .mutation(({ ctx, input }) => ctx.personalApi.removeCustomModel(input.provider, input.model)),
  resetModels: personalProcedure
    .input(providerInput)
    .mutation(({ ctx, input }) => ctx.personalApi.resetModels(input.provider)),
  resolveChat: personalProcedure.query(({ ctx }) => ctx.personalApi.resolveChat()),
  saveApiKey: personalProcedure
    .input(providerInput.extend({ apiKey: apiKeySchema.nullable() }))
    .mutation(({ ctx, input }) => ctx.personalApi.saveApiKey(input.provider, input.apiKey)),
  setConnectionEnabled: personalProcedure
    .input(z.object({ enabled: z.boolean(), provider: providerSchema }))
    .mutation(({ ctx, input }) =>
      ctx.personalApi.setConnectionEnabled(input.provider, input.enabled),
    ),
  setModelsEnabled: personalProcedure
    .input(
      providerInput.extend({
        enabled: z.boolean(),
        modelIds: z.array(modelIdSchema).min(1).max(400),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.personalApi.setModelsEnabled(input.provider, input.modelIds, input.enabled),
    ),
  setResponseApiEnabled: personalProcedure
    .input(z.object({ enabled: z.boolean() }))
    .mutation(({ ctx, input }) => ctx.personalApi.setResponseApiEnabled(input.enabled)),
  setRoleModel: personalProcedure
    .input(z.object({ role: personalModelRoleSchema, selection: selectionSchema.nullable() }))
    .mutation(({ ctx, input }) => ctx.personalApi.setRoleModel(input.role, input.selection)),
  setSelection: personalProcedure
    .input(selectionSchema)
    .mutation(({ ctx, input }) => ctx.personalApi.setSelection(input)),
  setSource: personalProcedure
    .input(
      z.object({ selection: selectionSchema.optional(), source: z.enum(['system', 'personal']) }),
    )
    .mutation(({ ctx, input }) => ctx.personalApi.setSource(input.source, input.selection)),
  updateCustomModel: personalProcedure
    .input(providerInput.extend({ model: customModelSchema }))
    .mutation(({ ctx, input }) => ctx.personalApi.updateCustomModel(input.provider, input.model)),
});
