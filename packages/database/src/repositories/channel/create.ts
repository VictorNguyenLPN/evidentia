import type { ChannelMemberConfig, ChannelVisibility } from '@lobechat/types';
import { and, eq } from 'drizzle-orm';

import { type ChannelItem, channelMembers, channels } from '../../schemas';
import type { LobeChatDatabase, Transaction } from '../../types';
import { type ChannelScope, findDirectChannel, insertOwnerMember } from './access';
import { addAgentMember, type ChannelAddAgentInput, requireChannelAgent } from './agent';
import type { ChannelContacts } from './contacts';
import { ChannelError } from './error';
import { addChannelUser } from './people';
import type { ChannelAccess } from './types';

export interface CreateChannelParams {
  agentConfig?: ChannelMemberConfig;
  agentId?: string;
  agents?: ChannelAddAgentInput[];
  metadata?: ChannelItem['metadata'];
  projectId?: string;
  sharedAgent?: boolean;
  title: string;
  userIds?: string[];
  visibility?: ChannelVisibility;
}

export interface CreateGroupFromDirectParams {
  agents?: ChannelAddAgentInput[];
  title: string;
  userIds?: string[];
}

export const createChannel = async (
  db: LobeChatDatabase,
  scope: ChannelScope,
  contacts: ChannelContacts,
  params: CreateChannelParams,
) =>
  db.transaction(async (tx) => {
    const { agentId } = params;
    if (
      agentId !== undefined &&
      (!agentId.trim() ||
        params.visibility === 'public' ||
        !!params.agents?.length ||
        !!params.userIds?.length)
    )
      throw new ChannelError(
        'BAD_REQUEST',
        'A direct conversation requires an Agent and private visibility',
      );
    if (agentId) {
      // Only the service opens one with another person's shared Agent, after resolving the
      // share the person reached; a plain Agent id never does.
      await requireChannelAgent(tx, scope.workspaceId, scope.userId, agentId, {
        allowShared: !!params.sharedAgent,
      });
      const existing = await findDirectChannel(tx, scope, agentId);
      if (existing) return existing;
    }
    const insert = tx.insert(channels).values({
      agentId,
      metadata: params.metadata,
      projectId: params.projectId,
      title: params.title,
      userId: scope.userId,
      visibility: params.visibility,
      workspaceId: scope.workspaceId,
    });
    // A concurrent open of the same direct conversation wins the unique index; reuse its row.
    const [channel] = agentId
      ? await insert.onConflictDoNothing().returning()
      : await insert.returning();
    if (!channel) {
      const existing = agentId ? await findDirectChannel(tx, scope, agentId) : undefined;
      if (existing) return existing;
      throw new ChannelError('CONFLICT', 'The direct conversation is unavailable');
    }
    const member = await insertOwnerMember(tx, channel.id, scope.userId);

    if (agentId) await addAgentMember(tx, channel, member, { agentId, config: params.agentConfig });
    for (const agent of params.agents ?? []) await addAgentMember(tx, channel, member, agent);
    const access = { channel, member } satisfies ChannelAccess;
    for (const userId of new Set(params.userIds))
      await addChannelUser(tx, contacts, access, userId);

    return access;
  });

export const createGroupFromDirectChannel = async (
  tx: Transaction,
  scope: ChannelScope,
  contacts: ChannelContacts,
  direct: ChannelItem,
  params: CreateGroupFromDirectParams,
) => {
  if (!direct.agentId)
    throw new ChannelError('BAD_REQUEST', 'Only a direct conversation starts a group');
  if (!params.agents?.length && !params.userIds?.length)
    throw new ChannelError('BAD_REQUEST', 'Invite at least one person or Agent');
  const [bound] = await tx
    .select()
    .from(channelMembers)
    .where(
      and(
        eq(channelMembers.channelId, direct.id),
        eq(channelMembers.agentId, direct.agentId),
        eq(channelMembers.status, 'active'),
      ),
    )
    .limit(1);
  if (!bound) throw new ChannelError('NOT_FOUND', 'Agent member not found');

  const [channel] = await tx
    .insert(channels)
    .values({ title: params.title, userId: scope.userId, workspaceId: scope.workspaceId })
    .returning();
  const member = await insertOwnerMember(tx, channel.id, scope.userId);
  const access = { channel, member } satisfies ChannelAccess;
  await addAgentMember(tx, channel, member, {
    agentId: direct.agentId,
    config: bound.config ?? undefined,
    description: bound.description,
    name: bound.name ?? undefined,
  });
  for (const agent of params.agents ?? []) await addAgentMember(tx, channel, member, agent);
  for (const userId of new Set(params.userIds)) await addChannelUser(tx, contacts, access, userId);
  return access;
};
