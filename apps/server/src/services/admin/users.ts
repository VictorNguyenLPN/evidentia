import { TRPCError } from '@trpc/server';
import { and, asc, count, eq, inArray, or, sql } from 'drizzle-orm';

import { ADMIN_PAGE_SIZE } from '@/const/admin';
import { AGENT_TRANSFER_PENDING_OWNER_DELETE } from '@/database/models/agentTransferJob';
import { UserModel } from '@/database/models/user';
import { files, messages, topics, users } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { notCopiedTranscript } from '@/database/utils/copiedTranscript';
import { ilikeContains } from '@/database/utils/like';
import { notShareVisitorTopic } from '@/database/utils/shareVisitor';
import { notTrashed } from '@/database/utils/softDelete';
import { hasAdminRole } from '@/utils/adminRole';

const recordedUsage = sql`COALESCE(${messages.usage}, ${messages.metadata}->'usage')`;
const recordedTokens = sql`COALESCE(
  (${recordedUsage}->>'totalTokens')::numeric,
  COALESCE((${recordedUsage}->>'totalInputTokens')::numeric, (${messages.metadata}->>'totalInputTokens')::numeric, 0)
    + COALESCE((${recordedUsage}->>'totalOutputTokens')::numeric, (${messages.metadata}->>'totalOutputTokens')::numeric, 0)
)`;

export const deleteAdminUser = async (db: LobeChatDatabase, userId: string) => {
  const { auth } = await import('@/auth');
  const { internalAdapter } = await auth.$context;

  // Only delete persisted accounts. Anonymous share visitors also have a sender ID.
  if (await db.$count(users, eq(users.id, userId))) {
    try {
      await UserModel.deleteUser(db, userId);
    } catch (cause) {
      if (cause instanceof Error && cause.message === AGENT_TRANSFER_PENDING_OWNER_DELETE) {
        throw new TRPCError({ code: 'CONFLICT', cause });
      }
      throw cause;
    }
  }

  // The database cascade deletes session rows; Better Auth also keeps cached sessions.
  await internalAdapter.deleteUserSessions(userId);
};

export const listAdminUsers = async (db: LobeChatDatabase, offset: number, search: string) => {
  const where = search
    ? or(ilikeContains(users.fullName, search), ilikeContains(users.email, search))
    : undefined;
  const [total, rows] = await Promise.all([
    db.$count(users, where),
    db
      .select({ email: users.email, id: users.id, name: users.fullName, role: users.role })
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
    users: rows.map(({ email, id, name, role }) => {
      const usage = usageByUser.get(id);
      const accountRole: 'admin' | 'user' = hasAdminRole(role) ? 'admin' : 'user';
      return {
        email,
        fileCount: filesByUser.get(id) ?? 0,
        id,
        messageCount: usage?.messageCount ?? 0,
        name,
        role: accountRole,
        tokenCount: usage?.tokenCount ?? 0,
      };
    }),
  };
};
