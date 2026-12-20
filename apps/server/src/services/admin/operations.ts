import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, inArray, isNull, lte, or, sql } from 'drizzle-orm';

import { ADMIN_PAGE_SIZE } from '@/const/admin';
import {
  type AdminOperationKind,
  adminOperations,
  type AdminOperationState,
} from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import type { AdminPublicLawIngestInput } from '@/types/adminDatabase';

import { recordAdminEvent } from './audit';
import { ingestPublicLawBatch, readPublicLawIngestConfig } from './publicLawIngest';
import { deleteAdminUser } from './users';

const LAW_TARGET = 'public-laws';
const LEASE_MS = 90_000;

export const listAdminOperations = async (
  db: LobeChatDatabase,
  filters: { kind?: AdminOperationKind; offset: number; state?: AdminOperationState },
) => {
  const where = and(
    filters.kind ? eq(adminOperations.kind, filters.kind) : undefined,
    filters.state ? eq(adminOperations.state, filters.state) : undefined,
  );
  const rows = await db
    .select()
    .from(adminOperations)
    .where(where)
    .orderBy(desc(adminOperations.createdAt), desc(adminOperations.id))
    .limit(ADMIN_PAGE_SIZE + 1)
    .offset(filters.offset);
  return { hasMore: rows.length > ADMIN_PAGE_SIZE, items: rows.slice(0, ADMIN_PAGE_SIZE) };
};

export const queuePublicLawIngest = async (
  db: LobeChatDatabase,
  actorId: string,
  input: Pick<AdminPublicLawIngestInput, 'selection'>,
) => {
  const config = await readPublicLawIngestConfig(db);
  const selection = config.mode === 'environment' ? config.selection : input.selection;
  if (
    !selection ||
    config.mode === 'invalid' ||
    (config.mode === 'managed' &&
      !config.providers.some(
        ({ id, models }) =>
          id === selection.provider && models.some(({ id }) => id === selection.model),
      ))
  )
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Select an available embedding model.',
    });
  return db.transaction(async (tx) => {
    const [job] = await tx
      .insert(adminOperations)
      .values({
        ...selection,
        actorId,
        kind: 'publicLawEmbedding',
        target: LAW_TARGET,
      })
      .onConflictDoNothing()
      .returning({ id: adminOperations.id });
    if (!job)
      throw new TRPCError({ code: 'CONFLICT', message: 'An embedding operation is already open.' });
    await recordAdminEvent(tx, {
      action: 'publicLaw.embedding.queued',
      actorId,
      details: { ...selection, operationId: job.id },
      target: LAW_TARGET,
    });
    return job;
  });
};

export const controlAdminOperation = (
  db: LobeChatDatabase,
  actorId: string,
  id: string,
  action: 'pause' | 'resume' | 'cancel',
) =>
  db.transaction(async (tx) => {
    const [job] = await tx
      .select()
      .from(adminOperations)
      .where(eq(adminOperations.id, id))
      .for('update');
    if (!job) throw new TRPCError({ code: 'NOT_FOUND' });
    let state: AdminOperationState;
    if (
      action === 'pause' &&
      job.kind === 'publicLawEmbedding' &&
      ['queued', 'running'].includes(job.state)
    ) {
      state = job.leaseUntil ? 'pausing' : 'paused';
    } else if (action === 'resume' && (job.state === 'paused' || job.state === 'failed')) {
      state = 'queued';
    } else if (
      action === 'cancel' &&
      (job.state === 'queued' ||
        (job.kind === 'publicLawEmbedding' && ['paused', 'failed'].includes(job.state)))
    ) {
      state = 'cancelled';
    } else {
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'This operation has changed. Refresh its status.',
      });
    }
    await tx
      .update(adminOperations)
      .set({
        ...(action === 'resume' && { actorId }),
        errorCode: null,
        leaseUntil: state === 'pausing' ? job.leaseUntil : null,
        state,
      })
      .where(eq(adminOperations.id, id));
    await recordAdminEvent(tx, {
      action: `operation.${action}`,
      actorId,
      details: { operationId: id, state },
      target: job.target,
    });
  });

const claim = (db: LobeChatDatabase) =>
  db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .update(adminOperations)
      .set({ leaseUntil: null, state: 'paused' })
      .where(and(eq(adminOperations.state, 'pausing'), lte(adminOperations.leaseUntil, now)));
    const [next] = await tx
      .select({ id: adminOperations.id })
      .from(adminOperations)
      .where(
        and(
          inArray(adminOperations.state, ['queued', 'running']),
          or(isNull(adminOperations.leaseUntil), lte(adminOperations.leaseUntil, now)),
        ),
      )
      .orderBy(asc(adminOperations.updatedAt), asc(adminOperations.id))
      .limit(1)
      .for('update', { skipLocked: true });
    if (!next) return;
    const leaseUntil = new Date(now.getTime() + LEASE_MS);
    const [job] = await tx
      .update(adminOperations)
      .set({ leaseUntil, state: 'running' })
      .where(eq(adminOperations.id, next.id))
      .returning();
    return { ...job, leaseUntil };
  });

export const runNextAdminOperation = async (db: LobeChatDatabase) => {
  const job = await claim(db);
  if (!job) return false;

  let patch: Partial<typeof adminOperations.$inferInsert>;
  let done = false;
  try {
    if (job.kind === 'deleteUser') {
      await deleteAdminUser(db, job.actorId, job.target);
      patch = {};
      done = true;
    } else {
      if (!job.model || !job.provider) throw new TRPCError({ code: 'PRECONDITION_FAILED' });
      const config = await readPublicLawIngestConfig(db);
      if (
        config.mode === 'environment' &&
        (config.selection.model !== job.model || config.selection.provider !== job.provider)
      ) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED' });
      }
      const batch = await ingestPublicLawBatch(db, job.actorId, {
        dimensions: job.dimensions ?? undefined,
        selection: { model: job.model, provider: job.provider },
      });
      patch =
        batch.stage === 'preparing'
          ? { prepared: job.prepared + batch.preparedDocuments }
          : { dimensions: batch.dimensions, embedded: batch.embedded, total: batch.total };
      done = batch.stage === 'embedding' && batch.embedded === batch.total;
    }
  } catch (error) {
    patch = { errorCode: error instanceof TRPCError ? error.code : 'INTERNAL_SERVER_ERROR' };
  }

  await db.transaction(async (tx) => {
    const state = patch.errorCode ? 'failed' : done ? 'done' : undefined;
    const [updated] = await tx
      .update(adminOperations)
      .set({
        ...patch,
        leaseUntil: null,
        state:
          state ??
          sql`CASE WHEN ${adminOperations.state} = 'pausing' THEN 'paused' ELSE 'running' END`,
      })
      .where(and(eq(adminOperations.id, job.id), eq(adminOperations.leaseUntil, job.leaseUntil)))
      .returning({ state: adminOperations.state });
    if (updated && updated.state !== 'running') {
      await recordAdminEvent(tx, {
        action: `operation.${updated.state}`,
        actorId: job.actorId,
        details: { error: patch.errorCode ?? null, operationId: job.id },
        target: job.target,
      });
    }
  });
  return true;
};

const processWorkers = globalThis as typeof globalThis & {
  evidentiaAdminOperationTick?: () => Promise<boolean>;
  evidentiaAdminOperationWorker?: ReturnType<typeof setInterval>;
};

export const ensureAdminOperationWorker = (db: LobeChatDatabase) => {
  if (process.env.VERCEL_ENV) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'System operations need the long-running Evidentia server.',
    });
  }
  if (process.env.NODE_ENV !== 'test') startAdminOperationWorker(async () => db);
};

export const startAdminOperationWorker = (loadDb: () => Promise<LobeChatDatabase>) => {
  const existing = processWorkers.evidentiaAdminOperationWorker;
  const canReuse = existing && processWorkers.evidentiaAdminOperationTick;
  // Keep the timer across development reloads while dispatching to the current operation code.
  processWorkers.evidentiaAdminOperationTick = async () => runNextAdminOperation(await loadDb());
  if (canReuse) return;
  if (existing) clearInterval(existing);
  let working = false;
  const worker = setInterval(async () => {
    if (working) return;
    working = true;
    try {
      await processWorkers.evidentiaAdminOperationTick?.();
    } catch (error) {
      // Log only a classification. Drizzle errors can include raw bound values.
      console.error(
        '[Admin operations] Worker failed',
        error instanceof Error ? error.name : 'unknown',
      );
    } finally {
      working = false;
    }
  }, 3000);
  processWorkers.evidentiaAdminOperationWorker = worker;
  worker.unref();
};
