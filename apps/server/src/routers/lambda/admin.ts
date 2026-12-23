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
import { getProviderImpact, withAdminAiChange } from '@/server/services/admin/aiChanges';
import { listAdminEvents, recordAdminEvent } from '@/server/services/admin/audit';
import { requireSystemAdmin } from '@/server/services/admin/authorization';
import {
  analyzeAdminTable,
  checkAdminGraph,
  checkAdminVectorCoverage,
  readAdminDatabase,
  readAdminVectorIndexes,
} from '@/server/services/admin/database';
import { readAdminHealth } from '@/server/services/admin/health';
import {
  controlAdminOperation,
  ensureAdminOperationWorker,
  listAdminOperations,
  queuePublicLawIngest,
} from '@/server/services/admin/operations';
import {
  applyPublicLawImportBatch,
  discardPublicLawImportBatch,
  getPublicLawImportBatch,
  getPublicLawRevisionSyncStatus,
  listPublicLawImportBatches,
  previewPublicLawImport,
  PublicLawImportError,
  stagePublicLawImport,
} from '@/server/services/admin/publicLawCrawler';
import { previewPublicLawSearch } from '@/server/services/admin/publicLawIngest';
import {
  getAdminUserDetails,
  listAdminUsers,
  queueAdminUserDeletion,
  readRecordedChatUsage,
  updateAdminUser,
} from '@/server/services/admin/users';
import {
  getManagedModelRoutes,
  getManagedProviderRouting,
  selectManagedProviderCandidates,
  setManagedProviderRouting,
} from '@/server/services/managedAi';
import {
  getServiceModelRecommendationSettings,
  setServiceModelRecommendation,
} from '@/server/services/systemAgent/serviceModels';

const systemAdminProcedure = authedProcedure.use(serverDatabase).use(async ({ ctx, next }) => {
  await requireSystemAdmin(ctx);
  return next();
});
const reason = z.string().trim().min(1).max(300);
const offset = z.number().int().nonnegative().max(100_000);
const userId = z.string().min(1).max(255);

const mapImportError = (error: unknown): never => {
  if (error instanceof PublicLawImportError) {
    const code =
      error.code === 'BATCH_NOT_FOUND'
        ? 'NOT_FOUND'
        : error.code === 'BATCH_CONFLICT' || error.code === 'REVISION_CONFLICT'
          ? 'CONFLICT'
          : error.code === 'PAYLOAD_TOO_LARGE'
            ? 'PAYLOAD_TOO_LARGE'
            : error.code === 'PUBLISH_FAILED'
              ? 'BAD_GATEWAY'
              : error.code === 'BATCH_HAS_INVALID_ITEMS' ||
                  error.code === 'INCOMPLETE_CRAWLER_BATCH'
                ? 'PRECONDITION_FAILED'
                : 'BAD_REQUEST';
    throw new TRPCError({ cause: error, code, message: error.message });
  }
  throw error;
};

export const adminRouter = router({
  analyzeTable: systemAdminProcedure
    .input(z.object({ table: z.enum(ADMIN_DATABASE_TABLES) }))
    .mutation(async ({ ctx, input }) => {
      await analyzeAdminTable(ctx.serverDB, input.table);
      await recordAdminEvent(ctx.serverDB, {
        action: 'database.analyze',
        actorId: ctx.userId,
        target: input.table,
      });
    }),
  auditEvents: systemAdminProcedure
    .input(
      z.object({
        action: z.string().trim().max(100).optional(),
        actorId: z.string().trim().max(255).optional(),
        before: z.iso.datetime({ offset: true }).optional(),
        from: z.union([z.iso.date(), z.iso.datetime({ offset: true })]).optional(),
        offset,
        target: z.string().trim().max(255).optional(),
        through: z.iso.date().optional(),
      }),
    )
    .query(({ ctx, input }) => listAdminEvents(ctx.serverDB, input)),
  checkGraph: systemAdminProcedure
    .input(z.object({ graph: z.enum(ADMIN_DATABASE_GRAPHS) }))
    .mutation(({ ctx, input }) => checkAdminGraph(ctx.serverDB, input.graph)),
  checkVectorCoverage: systemAdminProcedure.mutation(({ ctx }) =>
    checkAdminVectorCoverage(ctx.serverDB),
  ),
  database: systemAdminProcedure.query(({ ctx }) => readAdminDatabase(ctx.serverDB)),
  health: systemAdminProcedure.query(({ ctx }) => readAdminHealth(ctx.serverDB)),
  deleteUser: systemAdminProcedure
    .input(z.object({ reason, userId }))
    .mutation(({ ctx, input }) => {
      ensureAdminOperationWorker(ctx.serverDB);
      return queueAdminUserDeletion(ctx.serverDB, ctx.userId, input.userId, input.reason);
    }),
  startPublicLawIngest: systemAdminProcedure
    .input(
      z.object({
        selection: serviceModelRefSchema.optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      ensureAdminOperationWorker(ctx.serverDB);
      return queuePublicLawIngest(ctx.serverDB, ctx.userId, input);
    }),
  operations: systemAdminProcedure
    .input(
      z.object({
        kind: z.enum(['deleteUser', 'publicLawEmbedding']).optional(),
        offset,
        state: z
          .enum(['queued', 'running', 'pausing', 'paused', 'failed', 'done', 'cancelled'])
          .optional(),
      }),
    )
    .query(({ ctx, input }) => listAdminOperations(ctx.serverDB, input)),
  controlOperation: systemAdminProcedure
    .input(
      z.object({
        action: z.enum(['pause', 'resume', 'cancel']),
        id: z.string().uuid(),
      }),
    )
    .mutation(({ ctx, input }) => {
      if (input.action === 'resume') ensureAdminOperationWorker(ctx.serverDB);
      return controlAdminOperation(ctx.serverDB, ctx.userId, input.id, input.action);
    }),
  providerRouting: systemAdminProcedure.query(({ ctx }) => getManagedProviderRouting(ctx.serverDB)),
  previewPublicLawSearch: systemAdminProcedure
    .input(
      z.object({
        dimensions: z.number().int().min(1).max(16_000),
        query: z.string().trim().min(1).max(500),
        selection: serviceModelRefSchema,
      }),
    )
    .mutation(({ ctx, input }) =>
      previewPublicLawSearch(
        ctx.serverDB,
        ctx.userId,
        input.selection,
        input.dimensions,
        input.query,
      ),
    ),
  previewPublicLawImport: systemAdminProcedure
    .input(
      z.object({
        payload: z.unknown(),
        sourceRef: z.string().trim().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await previewPublicLawImport(ctx.serverDB, input.payload, {
          sourceRef: input.sourceRef,
        });
      } catch (error) {
        return mapImportError(error);
      }
    }),
  stagePublicLawImport: systemAdminProcedure
    .input(
      z.object({
        payload: z.unknown(),
        sourceRef: z.string().trim().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await stagePublicLawImport(ctx.serverDB, ctx.userId, input.payload, {
          sourceRef: input.sourceRef,
        });
      } catch (error) {
        return mapImportError(error);
      }
    }),
  listPublicLawImportBatches: systemAdminProcedure
    .input(
      z.object({
        limit: z.number().int().min(1).max(50).default(20),
        offset,
        status: z.enum(['staged', 'applied', 'failed', 'discarded']).optional(),
      }),
    )
    .query(({ ctx, input }) => listPublicLawImportBatches(ctx.serverDB, input)),
  getPublicLawImportBatch: systemAdminProcedure
    .input(z.object({ batchId: z.string().min(1).max(128) }))
    .query(async ({ ctx, input }) => {
      try {
        return await getPublicLawImportBatch(ctx.serverDB, input.batchId);
      } catch (error) {
        return mapImportError(error);
      }
    }),
  applyPublicLawImportBatch: systemAdminProcedure
    .input(
      z.object({
        allowPartial: z.boolean().optional(),
        batchId: z.string().min(1).max(128),
        prepareChunks: z.boolean().optional(),
        publishEmbeddings: z.boolean().optional(),
        selection: serviceModelRefSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await applyPublicLawImportBatch(ctx.serverDB, ctx.userId, input.batchId, {
          allowPartial: input.allowPartial,
          prepareChunks: input.prepareChunks,
          publishEmbeddings: input.publishEmbeddings,
          selection: input.selection,
        });
      } catch (error) {
        return mapImportError(error);
      }
    }),
  discardPublicLawImportBatch: systemAdminProcedure
    .input(
      z.object({
        batchId: z.string().min(1).max(128),
        reason: reason.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await discardPublicLawImportBatch(
          ctx.serverDB,
          ctx.userId,
          input.batchId,
          input.reason,
        );
      } catch (error) {
        return mapImportError(error);
      }
    }),
  publicLawRevisionSyncStatus: systemAdminProcedure.query(({ ctx }) =>
    getPublicLawRevisionSyncStatus(ctx.serverDB),
  ),
  providerImpact: systemAdminProcedure
    .input(
      z.object({
        model: z.string().trim().max(256).optional(),
        provider: z.string().trim().min(1).max(256),
      }),
    )
    .query(({ ctx, input }) => getProviderImpact(ctx.serverDB, input.provider, input.model)),
  routingPreview: systemAdminProcedure
    .input(serviceModelRefSchema)
    .query(async ({ ctx, input }) => {
      const [settings, routes] = await Promise.all([
        getManagedProviderRouting(ctx.serverDB),
        getManagedModelRoutes(ctx.serverDB),
      ]);
      const choices = routes.get(input.model) ?? [];
      const providers = (enabled: boolean) =>
        selectManagedProviderCandidates(choices, input.provider, enabled).map(
          ({ providerId }) => providerId,
        );
      return { enabled: settings.enabled, pinned: providers(false), routed: providers(true) };
    }),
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
      withAdminAiChange(
        ctx.serverDB,
        {
          action: 'serviceModel.update',
          actorId: ctx.userId,
          details: {
            model: input.selection?.model ?? null,
            provider: input.selection?.provider ?? null,
          },
          target: input.role,
        },
        (db) => setServiceModelRecommendation(db, input.role, input.selection),
      ),
    ),
  setProviderRouting: systemAdminProcedure
    .input(z.object({ enabled: z.boolean() }))
    .mutation(({ ctx, input }) =>
      withAdminAiChange(
        ctx.serverDB,
        {
          action: 'provider.routing',
          actorId: ctx.userId,
          details: { enabled: input.enabled },
          target: 'routing',
        },
        (db) => setManagedProviderRouting(db, input.enabled),
      ),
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
        offset,
        role: z.enum(['admin', 'user']).optional(),
        search: z.string().trim().max(ADMIN_SEARCH_MAX_LENGTH).default(''),
        state: z.enum(['active', 'blocked']).optional(),
        verified: z.boolean().optional(),
      }),
    )
    .query(({ ctx, input: { offset, search, ...filters } }) =>
      listAdminUsers(ctx.serverDB, offset, search, filters),
    ),
  userDetails: systemAdminProcedure
    .input(z.object({ userId }))
    .query(({ ctx, input }) => getAdminUserDetails(ctx.serverDB, input.userId)),
  usage: systemAdminProcedure
    .input(z.object({ days: z.union([z.literal(7), z.literal(30)]) }))
    .query(({ ctx, input }) => readRecordedChatUsage(ctx.serverDB, input.days)),
  updateUser: systemAdminProcedure
    .input(
      z.object({
        action: z.enum(['admin', 'user', 'ban', 'unban', 'revoke']),
        reason,
        userId,
      }),
    )
    .mutation(({ ctx, input }) => updateAdminUser(ctx.serverDB, ctx.userId, input)),
});
