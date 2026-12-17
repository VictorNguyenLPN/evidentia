import { TRPCError } from '@trpc/server';
import { and, asc, count, eq, gt, inArray, or, sql } from 'drizzle-orm';

import { ADMIN_PAGE_SIZE } from '@/const/admin';
import { PERSONAL_CHAT_ROUTE_PREFIX } from '@/const/personalChatApi';
import {
  AGENT_TRANSFER_PENDING_OWNER_DELETE,
  AgentTransferJobModel,
} from '@/database/models/agentTransferJob';
import { UserModel } from '@/database/models/user';
import {
  adminOperations,
  files,
  messages,
  session,
  topics,
  users,
  workspaceMembers,
  workspaces,
} from '@/database/schemas';
import type { LobeChatDatabase, Transaction } from '@/database/types';
import { notCopiedTranscript } from '@/database/utils/copiedTranscript';
import { ilikeContains } from '@/database/utils/like';
import { notShareVisitorTopic } from '@/database/utils/shareVisitor';
import { notTrashed } from '@/database/utils/softDelete';
import { hasAdminRole } from '@/utils/adminRole';

import { recordAdminEvent } from './audit';
import { requireSystemAdmin } from './authorization';

const recordedUsage = sql`COALESCE(${messages.usage}, ${messages.metadata}->'usage')`;
const recordedTokens = sql`COALESCE(
  (${recordedUsage}->>'totalTokens')::numeric,
  COALESCE((${recordedUsage}->>'totalInputTokens')::numeric, (${messages.metadata}->>'totalInputTokens')::numeric, 0)
    + COALESCE((${recordedUsage}->>'totalOutputTokens')::numeric, (${messages.metadata}->>'totalOutputTokens')::numeric, 0)
)`;

export const readRecordedChatUsage = (db: LobeChatDatabase, days: 7 | 30) =>
  db.transaction(async (tx) => {
    const until = new Date();
    const from = new Date(until.getTime() - days * 86_400_000);
    const scope = sql<'personal' | 'system' | 'unknown'>`CASE
      WHEN ${messages.provider} IS NULL THEN 'unknown'
      WHEN left(${messages.provider}, ${PERSONAL_CHAT_ROUTE_PREFIX.length}) = ${PERSONAL_CHAT_ROUTE_PREFIX} THEN 'personal'
      ELSE 'system' END`.as('usage_scope');
    await tx.execute(sql`SELECT set_config('statement_timeout', '4000', true)`);
    const groups = await tx
      .select({
        cost: sql<number | null>`SUM(CASE WHEN jsonb_typeof(${recordedUsage}->'cost') = 'number'
          THEN (${recordedUsage}->>'cost')::numeric END)::double precision`,
        messageCount: count(),
        scope,
        tokenCount: sql<number>`COALESCE(SUM(${recordedTokens}), 0)::double precision`,
      })
      .from(messages)
      .leftJoin(topics, eq(messages.topicId, topics.id))
      .where(
        and(
          sql`${messages.createdAt} >= ${from.toISOString()}::timestamptz AND ${messages.createdAt} < ${until.toISOString()}::timestamptz`,
          eq(messages.role, 'assistant'),
          notCopiedTranscript(),
          notTrashed(messages.isDeleted),
          notTrashed(topics.isDeleted),
          notShareVisitorTopic(),
          sql`${recordedUsage} IS NOT NULL`,
        ),
      )
      .groupBy(sql`"usage_scope"`);
    return { from: from.toISOString(), groups, until: until.toISOString() };
  });

const revokeSessions = async (userId: string) => {
  const { auth } = await import('@/auth');
  const { internalAdapter } = await auth.$context;
  await internalAdapter.deleteUserSessions(userId);
};

const adminRole = sql<boolean>`'admin' = ANY(string_to_array(${users.role}, ','))`;
const activeBan = sql<boolean>`(${users.banned} IS TRUE AND
  (${users.banExpires} IS NULL OR ${users.banExpires} > now()))`;

const lockAccount = async (tx: Transaction, actorId: string, userId: string) => {
  if (actorId === userId) throw new TRPCError({ code: 'FORBIDDEN' });
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('evidentia.admin-account-write'))`);
  await requireSystemAdmin({ serverDB: tx as LobeChatDatabase, userId: actorId });
  const [user] = await tx
    .select({ blocked: activeBan, id: users.id, role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .for('update');
  return user;
};

const ensureAdminRemains = async (
  tx: Transaction,
  user: NonNullable<Awaited<ReturnType<typeof lockAccount>>>,
) => {
  if (user.blocked || !hasAdminRole(user.role)) return;
  const [remaining] = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(adminRole, sql`NOT ${activeBan}`, sql`${users.id} <> ${user.id}`))
    .limit(1);
  if (!remaining) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'An active system administrator is required.',
    });
  }
};

const ensureCanDelete = async (db: LobeChatDatabase | Transaction, userId: string) => {
  if (await db.$count(workspaces, eq(workspaces.primaryOwnerId, userId))) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Transfer workspace ownership first.',
    });
  }
  if (await AgentTransferJobModel.hasPendingJobTouchingUser(db as LobeChatDatabase, userId)) {
    throw new TRPCError({ code: 'CONFLICT', message: 'Agent transfer in progress.' });
  }
};

export const queueAdminUserDeletion = (
  db: LobeChatDatabase,
  actorId: string,
  userId: string,
  reason: string,
) =>
  db.transaction(async (tx) => {
    const user = await lockAccount(tx, actorId, userId);
    if (!user) throw new TRPCError({ code: 'NOT_FOUND' });
    await ensureAdminRemains(tx, user);
    await ensureCanDelete(tx, userId);
    const [job] = await tx
      .insert(adminOperations)
      .values({ actorId, kind: 'deleteUser', target: userId })
      .onConflictDoNothing()
      .returning({ id: adminOperations.id });
    if (!job)
      throw new TRPCError({ code: 'CONFLICT', message: 'A deletion operation already exists.' });
    await recordAdminEvent(tx, {
      action: 'user.delete.queued',
      actorId,
      details: { operationId: job.id },
      reason,
      target: userId,
    });
    return job;
  });

export const deleteAdminUser = async (db: LobeChatDatabase, actorId: string, userId: string) => {
  await db.transaction(async (tx) => {
    const user = await lockAccount(tx, actorId, userId);
    if (!user) return;
    await ensureAdminRemains(tx, user);
    await ensureCanDelete(tx, userId);
    try {
      await UserModel.deleteUser(tx as LobeChatDatabase, userId, { transactionTimeoutMs: 45_000 });
    } catch (cause) {
      if (cause instanceof Error && cause.message === AGENT_TRANSFER_PENDING_OWNER_DELETE) {
        throw new TRPCError({ code: 'CONFLICT', cause });
      }
      throw cause;
    }
  });
  await revokeSessions(userId);
};

export const updateAdminUser = async (
  db: LobeChatDatabase,
  actorId: string,
  input: { action: 'admin' | 'user' | 'ban' | 'unban' | 'revoke'; reason: string; userId: string },
) => {
  const { action, reason, userId } = input;
  await db.transaction(async (tx) => {
    const user = await lockAccount(tx, actorId, userId);
    if (!user) throw new TRPCError({ code: 'NOT_FOUND' });
    if (action === 'user' || action === 'ban') await ensureAdminRemains(tx, user);
    if (action === 'admin' || action === 'user') {
      const roles = (user.role?.split(',') ?? []).filter(
        (role) => role && role !== 'admin' && role !== 'user',
      );
      roles.push(action);
      await tx
        .update(users)
        .set({ role: roles.join(',') })
        .where(eq(users.id, userId));
    } else if (action === 'ban' || action === 'unban') {
      await tx
        .update(users)
        .set({
          banExpires: null,
          banReason: action === 'ban' ? reason : null,
          banned: action === 'ban',
        })
        .where(eq(users.id, userId));
    }
    await recordAdminEvent(tx, {
      action: `user.${action}`,
      actorId,
      details: { previousBlocked: user.blocked, previousRole: user.role },
      reason,
      target: userId,
    });
  });
  if (action === 'ban' || action === 'revoke') {
    try {
      await revokeSessions(userId);
    } catch (cause) {
      await recordAdminEvent(db, { action: 'user.sessions.failed', actorId, target: userId });
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Session revocation failed.',
        cause,
      });
    }
  }
};

export const getAdminUserDetails = async (db: LobeChatDatabase, userId: string) => {
  if (!(await db.$count(users, eq(users.id, userId)))) throw new TRPCError({ code: 'NOT_FOUND' });
  const [memberships, ownedWorkspaces, sessions, transferPending] = await Promise.all([
    db
      .select({ name: workspaces.name, role: workspaceMembers.role, id: workspaces.id })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(and(eq(workspaceMembers.userId, userId), sql`${workspaceMembers.deletedAt} IS NULL`))
      .orderBy(asc(workspaces.name), asc(workspaces.id))
      .limit(ADMIN_PAGE_SIZE),
    db.$count(workspaces, eq(workspaces.primaryOwnerId, userId)),
    db.$count(session, and(eq(session.userId, userId), gt(session.expiresAt, new Date()))),
    AgentTransferJobModel.hasPendingJobTouchingUser(db, userId),
  ]);
  return { memberships, ownedWorkspaces, sessions, transferPending };
};

export const listAdminUsers = async (
  db: LobeChatDatabase,
  offset: number,
  search: string,
  filters?: { role?: 'admin' | 'user'; state?: 'active' | 'blocked'; verified?: boolean },
) => {
  const where = and(
    search
      ? or(
          ilikeContains(users.fullName, search),
          ilikeContains(users.email, search),
          eq(users.id, search),
        )
      : undefined,
    filters?.role === 'admin'
      ? adminRole
      : filters?.role === 'user'
        ? sql`${adminRole} IS NOT TRUE`
        : undefined,
    filters?.state === 'blocked'
      ? activeBan
      : filters?.state === 'active'
        ? sql`NOT ${activeBan}`
        : undefined,
    filters?.verified === undefined ? undefined : eq(users.emailVerified, filters.verified),
  );
  const [total, rows] = await Promise.all([
    db.$count(users, where),
    db
      .select({
        blocked: activeBan.mapWith(Boolean),
        createdAt: users.createdAt,
        email: users.email,
        emailVerified: users.emailVerified,
        id: users.id,
        name: users.fullName,
        role: users.role,
      })
      .from(users)
      .where(where)
      .orderBy(asc(users.email), asc(users.id))
      .limit(ADMIN_PAGE_SIZE)
      .offset(offset),
  ]);
  if (rows.length === 0) return { total, users: [] };

  const ids = rows.map(({ id }) => id);
  const [fileCounts, messageUsage] = await Promise.all([
    db
      .select({ fileCount: count(), userId: files.userId })
      .from(files)
      .where(and(inArray(files.userId, ids), notTrashed(files.isDeleted)))
      .groupBy(files.userId),
    db
      .select({
        messageCount: count(),
        tokenCount: sql<number>`COALESCE(SUM(${recordedTokens})
          FILTER (WHERE ${messages.role} = 'assistant' AND ${notCopiedTranscript()}), 0)`.mapWith(
          Number,
        ),
        userId: messages.userId,
      })
      .from(messages)
      .leftJoin(topics, eq(messages.topicId, topics.id))
      .where(
        and(
          inArray(messages.userId, ids),
          notTrashed(messages.isDeleted),
          notTrashed(topics.isDeleted),
          notShareVisitorTopic(),
        ),
      )
      .groupBy(messages.userId),
  ]);
  const filesByUser = new Map(fileCounts.map(({ fileCount, userId }) => [userId, fileCount]));
  const usageByUser = new Map(messageUsage.map((usage) => [usage.userId, usage]));

  return {
    total,
    users: rows.map(({ role, ...account }) => {
      const { id } = account;
      const usage = usageByUser.get(id);
      const accountRole: 'admin' | 'user' = hasAdminRole(role) ? 'admin' : 'user';
      return {
        ...account,
        fileCount: filesByUser.get(id) ?? 0,
        messageCount: usage?.messageCount ?? 0,
        role: accountRole,
        tokenCount: usage?.tokenCount ?? 0,
      };
    }),
  };
};
