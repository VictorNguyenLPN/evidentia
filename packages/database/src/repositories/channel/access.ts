import type { ChannelMemberRole } from '@lobechat/types';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';

import { channelMembers, channels, workspaceMembers } from '../../schemas';
import type { LobeChatDatabase, Transaction } from '../../types';
import type { ChannelAccess } from './types';

export interface ChannelScope {
  userId: string;
  workspaceId: string | null;
}

const ROLE_RANK: Record<ChannelMemberRole, number> = { admin: 1, member: 0, owner: 2 };

export const hasRole = (role: ChannelMemberRole | null, minRole: ChannelMemberRole) =>
  ROLE_RANK[role ?? 'member'] >= ROLE_RANK[minRole];

/** Workspace roles that manage every group Channel they belong to in that workspace. */
const WORKSPACE_MANAGER_ROLES = ['owner', 'admin'];

/**
 * The caller's role as permission checks see it. A workspace owner or admin counts at least as
 * an admin of the group Channels they belong to in that workspace; direct and peer
 * conversations stay with their participants. The stored member row keeps its own role.
 */
export const callerRoleSql = (scope: ChannelScope) => {
  if (!scope.workspaceId) return sql<ChannelMemberRole | null>`${channelMembers.role}`;
  return sql<ChannelMemberRole | null>`CASE
    WHEN ${channelMembers.role} = 'owner' THEN ${channelMembers.role}
    WHEN ${channels.agentId} IS NULL AND ${channels.peerUserId} IS NULL AND EXISTS (
      SELECT 1 FROM ${workspaceMembers}
      WHERE ${workspaceMembers.workspaceId} = ${channels.workspaceId}
        AND ${workspaceMembers.userId} = ${scope.userId}
        AND ${workspaceMembers.deletedAt} IS NULL
        AND ${inArray(workspaceMembers.role, WORKSPACE_MANAGER_ROLES)}
    ) THEN 'admin'
    ELSE ${channelMembers.role}
  END`;
};

export const membershipWhere = (scope: ChannelScope) =>
  and(
    eq(channelMembers.actorType, 'user'),
    eq(channelMembers.userId, scope.userId),
    eq(channelMembers.status, 'active'),
    or(isNull(channels.agentId), eq(channels.userId, scope.userId)),
    scope.workspaceId ? eq(channels.workspaceId, scope.workspaceId) : isNull(channels.workspaceId),
  );

export const insertOwnerMember = async (tx: Transaction, channelId: string, userId: string) => {
  const [member] = await tx
    .insert(channelMembers)
    .values({
      actorType: 'user',
      channelId,
      lastReadSequence: 0,
      role: 'owner',
      userId,
    })
    .returning();
  return member;
};

export const findDirectChannel = async (
  tx: LobeChatDatabase | Transaction,
  scope: ChannelScope,
  agentId: string,
): Promise<ChannelAccess | undefined> => {
  const [row] = await tx
    .select({ channel: channels, member: channelMembers })
    .from(channels)
    .innerJoin(channelMembers, eq(channelMembers.channelId, channels.id))
    .where(
      and(eq(channels.agentId, agentId), eq(channels.userId, scope.userId), membershipWhere(scope)),
    )
    .limit(1);
  return row;
};

/** The caller's active membership, with the role permission checks see. */
export const readMemberAccess = async (tx: Transaction, scope: ChannelScope, channelId: string) => {
  const [row] = await tx
    .select({ channel: channels, member: channelMembers, role: callerRoleSql(scope) })
    .from(channels)
    .innerJoin(channelMembers, eq(channelMembers.channelId, channels.id))
    .where(and(eq(channels.id, channelId), membershipWhere(scope)))
    .limit(1);
  return row && { channel: row.channel, member: { ...row.member, role: row.role } };
};
