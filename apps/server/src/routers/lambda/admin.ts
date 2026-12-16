import { EVIDENTIA_SERVICE_MODEL_ROLES, serviceModelRefSchema } from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import {
  ADMIN_DATABASE_GRAPHS,
  ADMIN_DATABASE_TABLES,
  ADMIN_SEARCH_MAX_LENGTH,
} from '@/const/admin';
import { users } from '@/database/schemas';
import { authedProcedure, router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
import { requireSystemAdmin } from '@/server/services/admin/authorization';
import {
  analyzeAdminTable,
  checkAdminGraph,
  checkAdminVectorCoverage,
  readAdminDatabase,
  readAdminVectorIndexes,
} from '@/server/services/admin/database';
import {
  fetchPublicLawEmbeddingModels,
  ingestPublicLawBatch,
} from '@/server/services/admin/publicLawIngest';
import { deleteAdminUser, listAdminUsers } from '@/server/services/admin/users';
import {
  getServiceModelRecommendationSettings,
  setServiceModelRecommendation,
} from '@/server/services/systemAgent/serviceModels';

const systemAdminProcedure = authedProcedure.use(serverDatabase).use(async ({ ctx, next }) => {
  await requireSystemAdmin(ctx);
  return next();
});

const providerSchema = z.string().trim().min(1).max(80);
const providerCredentialsSchema = z.object({
  apiKey: z
    .string()
    .trim()
    .min(1)
    .max(8192)
    .regex(/^[^\r\n]+$/),
  baseURL: z.string().trim().min(1).max(2048).optional(),
});

export const adminRouter = router({
  analyzeTable: systemAdminProcedure
    .input(z.object({ table: z.enum(ADMIN_DATABASE_TABLES) }))
    .mutation(({ ctx, input }) => analyzeAdminTable(ctx.serverDB, input.table)),
  checkGraph: systemAdminProcedure
    .input(z.object({ graph: z.enum(ADMIN_DATABASE_GRAPHS) }))
    .mutation(({ ctx, input }) => checkAdminGraph(ctx.serverDB, input.graph)),
  checkVectorCoverage: systemAdminProcedure.mutation(({ ctx }) =>
    checkAdminVectorCoverage(ctx.serverDB),
  ),
  database: systemAdminProcedure.query(({ ctx }) => readAdminDatabase(ctx.serverDB)),
  deleteUser: systemAdminProcedure
    .input(z.object({ userId: z.string().min(1) }))
    .mutation(async ({ ctx, input: { userId } }) => {
      if (ctx.userId === userId) throw new TRPCError({ code: 'FORBIDDEN' });
      await deleteAdminUser(ctx.serverDB, userId);
    }),
  fetchPublicLawEmbeddingModels: systemAdminProcedure
    .input(providerCredentialsSchema.extend({ provider: providerSchema }))
    .mutation(({ input }) => fetchPublicLawEmbeddingModels(input)),
  ingestPublicLawBatch: systemAdminProcedure
    .input(
      z.object({
        credentials: providerCredentialsSchema.optional(),
        dimensions: z.number().int().min(1).max(16_000).optional(),
        selection: z
          .object({
            model: z.string().trim().min(1).max(250),
            provider: providerSchema,
          })
          .optional(),
      }),
    )
    .mutation(({ ctx, input }) => ingestPublicLawBatch(ctx.serverDB, ctx.userId, input)),
  serviceModelRecommendations: systemAdminProcedure.query(({ ctx }) =>
    getServiceModelRecommendationSettings(ctx.serverDB),
  ),
  setServiceModelRecommendation: systemAdminProcedure
    .input(
      z.object({
        role: z.enum(EVIDENTIA_SERVICE_MODEL_ROLES),
        selection: serviceModelRefSchema.nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      setServiceModelRecommendation(ctx.serverDB, input.role, input.selection),
    ),
  status: systemAdminProcedure.query(async ({ ctx }) => {
    const [accounts, database, indexes] = await Promise.allSettled([
      ctx.serverDB.$count(users),
      ctx.serverDB.execute(sql`SELECT 1`),
      readAdminVectorIndexes(ctx.serverDB),
    ]);

    return {
      accountCount: accounts.status === 'fulfilled' ? accounts.value : null,
      checkedAt: new Date().toISOString(),
      databaseReachable: database.status === 'fulfilled',
      vectorIndexesNeedingAttention:
        indexes.status === 'fulfilled' ? indexes.value.filter(({ ready }) => !ready).length : null,
    };
  }),
  users: systemAdminProcedure
    .input(
      z.object({
        offset: z.number().int().nonnegative(),
        search: z.string().trim().max(ADMIN_SEARCH_MAX_LENGTH).default(''),
      }),
    )
    .query(({ ctx, input: { offset, search } }) => listAdminUsers(ctx.serverDB, offset, search)),
});
