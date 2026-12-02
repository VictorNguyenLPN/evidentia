import type {
  ChannelAvatarMember,
  ChannelLastMessage,
  ChannelMemberRole,
  ChannelReplyJob,
  ChannelThreadMention,
} from '@lobechat/types';
import { agentDisplayName } from '@lobechat/types';
import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';

import type { ChannelItem } from '../../schemas';
import { agents, agentShares, channelJobs, channelMembers, channels } from '../../schemas';
import type { LobeChatDatabase } from '../../types';
import { agentTitleSql } from '../../utils/inboxAgent';
import { notTrashed } from '../../utils/softDelete';
import { callerRoleSql, type ChannelScope, hasRole, membershipWhere } from './access';
import { sharedAgentFields } from './agent';
import { channelAvatarMembers } from './avatars';
import { withDisplayTitles } from './displayTitle';
import { channelLastMessages } from './lastMessage';
import { notificationsMutedSql } from './notificationMute';
import { peerOf } from './peer';
import { listUnjoinedOpenChannels } from './projectAccess';
import { channelReadCounts, channelThreadMentions } from './threadMentions';

export const listChannels = async (
  db: LobeChatDatabase,
  scope: ChannelScope,
): Promise<
  Array<
    ChannelItem & {
      agentIds: string[];
      canDelete: boolean;
      /** False for an open project Channel the caller can read but has not joined. */
      joined: boolean;
      lastMessage: ChannelLastMessage | null;
      lastReadSequence: number;
      memberAvatars: ChannelAvatarMember[];
      memberRole: ChannelMemberRole | null;
      mentionCount: number;
      hidden: boolean;
      notificationsMuted: boolean;
      pinnedAt: Date | null;
      replyJobs: ChannelReplyJob[];
      sectionId: string | null;
      sharedAgentHandle: string | null;
      threadMentions: ChannelThreadMention[];
      unreadCount: number;
      displayTitle: string;
    }
  >
> => {
  const rows = await db
    .select({
      agentOwnerId: agents.userId,
      agentVisibility: agents.visibility,
      agentWorkspaceId: agents.workspaceId,
      channel: channels,
      hidden: channelMembers.hidden,
      lastReadSequence: channelMembers.lastReadSequence,
      memberId: channelMembers.id,
      notificationsMuted: notificationsMutedSql(),
      pinnedAt: channelMembers.pinnedAt,
      role: callerRoleSql(scope),
      sectionId: channelMembers.sectionId,
      shareId: agentShares.id,
      shareSlug: sql<string | null>`${agentShares.shareConfig} ->> 'slug'`,
    })
    .from(channels)
    .innerJoin(channelMembers, eq(channelMembers.channelId, channels.id))
    .leftJoin(agents, eq(agents.id, channels.agentId))
    .leftJoin(agentShares, eq(agentShares.agentId, channels.agentId))
    .where(
      and(membershipWhere(scope), notTrashed(channels.isDeleted), isNull(channels.agentPairKey)),
    )
    .orderBy(desc(channels.createdAt));
  const open = await listUnjoinedOpenChannels(db, scope.userId, scope.workspaceId);
  const previewIds = [...rows.map(({ channel }) => channel.id), ...open.map(({ id }) => id)];

  const lastMessageOf = await channelLastMessages(db, previewIds, scope.userId);

  // Main-conversation replies the list row shows as in progress: ones that can still publish,
  // and stopped ones whose writer has not exited yet.
  const pending = rows.length
    ? await db
        .select({
          blockedCode: channelJobs.blockedCode,
          channelId: channelJobs.channelId,
          id: channelJobs.id,
          memberId: channelJobs.memberId,
          publicationRevoked: channelJobs.publicationRevoked,
          status: channelJobs.status,
          threadId: channelJobs.threadId,
          writerHeld: channelJobs.writerHeld,
        })
        .from(channelJobs)
        .where(
          and(
            inArray(
              channelJobs.channelId,
              rows.map(({ channel }) => channel.id),
            ),
            isNull(channelJobs.threadId),
            or(
              and(
                eq(channelJobs.publicationRevoked, false),
                inArray(channelJobs.status, ['queued', 'running']),
              ),
              and(eq(channelJobs.publicationRevoked, true), eq(channelJobs.writerHeld, true)),
            ),
          ),
        )
        .orderBy(desc(channelJobs.createdAt))
    : [];
  const replyJobsOf = new Map<string, ChannelReplyJob[]>();
  for (const { channelId, ...job } of pending) {
    const jobs = replyJobsOf.get(channelId) ?? [];
    jobs.push(job);
    replyJobsOf.set(channelId, jobs);
  }

  const { mentionCountOf, unreadCountOf } = await channelReadCounts(db, rows);

  // Thread mentions outlive the read position, which opening the main conversation moves.
  const threadMentionsOf = await channelThreadMentions(
    db,
    rows.map(({ memberId }) => memberId),
  );

  // A group Channel's list avatar pictures its first members; a direct one, its Agent or the
  // other person, which also pictures a shared Agent the caller has no sidebar row for.
  const avatarsOf = await channelAvatarMembers(db, previewIds, scope.userId);

  // Every active Agent member, so a page about one Agent can list the Channels it takes part in;
  // the avatars above are capped and leave later members out.
  const agentMembers = previewIds.length
    ? await db
        .select({ agentId: channelMembers.agentId, channelId: channelMembers.channelId })
        .from(channelMembers)
        .where(
          and(
            inArray(channelMembers.channelId, previewIds),
            eq(channelMembers.actorType, 'agent'),
            eq(channelMembers.status, 'active'),
            isNotNull(channelMembers.agentId),
          ),
        )
        .orderBy(channelMembers.createdAt)
    : [];
  const agentIdsOf = new Map<string, string[]>();
  for (const { agentId, channelId } of agentMembers) {
    const ids = agentIdsOf.get(channelId) ?? [];
    ids.push(agentId!);
    agentIdsOf.set(channelId, ids);
  }

  const joined = rows.map(
    ({
      channel,
      hidden,
      lastReadSequence,
      notificationsMuted,
      pinnedAt,
      role,
      sectionId,
      shareId,
      shareSlug,
      ...agent
    }) => ({
      ...channel,
      agentIds: agentIdsOf.get(channel.id) ?? [],
      ...sharedAgentFields(channel, agent, scope.userId, shareSlug ?? shareId),
      canDelete: hasRole(role, 'admin'),
      hidden,
      joined: true,
      lastMessage: lastMessageOf.get(channel.id) ?? null,
      lastReadSequence: lastReadSequence ?? 0,
      memberAvatars: avatarsOf.get(channel.id) ?? [],
      memberRole: role,
      mentionCount: mentionCountOf.get(channel.id) ?? 0,
      notificationsMuted,
      peerUserId: peerOf(channel, scope.userId),
      pinnedAt,
      replyJobs: replyJobsOf.get(channel.id) ?? [],
      sectionId,
      threadMentions: threadMentionsOf.get(channel.id) ?? [],
      unreadCount: unreadCountOf.get(channel.id) ?? 0,
    }),
  );
  const items = [
    ...joined,
    // Not joined: nothing is unread or pending for the caller yet.
    ...open.map((channel) => ({
      ...channel,
      agentIds: agentIdsOf.get(channel.id) ?? [],
      canDelete: false,
      hidden: false,
      joined: false,
      lastMessage: lastMessageOf.get(channel.id) ?? null,
      lastReadSequence: channel.sequence,
      memberAvatars: avatarsOf.get(channel.id) ?? [],
      memberRole: null,
      mentionCount: 0,
      notificationsMuted: false,
      peerUserId: peerOf(channel, scope.userId),
      pinnedAt: null,
      replyJobs: [],
      sectionId: null,
      sharedAgent: false,
      sharedAgentHandle: null,
      threadMentions: [],
      unreadCount: 0,
    })),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return withDisplayTitles(db, items);
};

export const listChannelDirectory = async (
  db: LobeChatDatabase,
  scope: ChannelScope,
): Promise<
  Array<{
    agents: Array<{
      agentId: string;
      description: string | null;
      memberId: string;
      name: string;
    }>;
    channel: ChannelItem;
  }>
> => {
  const rows = await db
    .select({ channel: channels })
    .from(channels)
    .innerJoin(channelMembers, eq(channelMembers.channelId, channels.id))
    .where(
      and(membershipWhere(scope), notTrashed(channels.isDeleted), eq(channels.status, 'active')),
    )
    .orderBy(desc(channels.createdAt));
  if (!rows.length) return [];

  const members = await db
    .select({
      agentId: channelMembers.agentId,
      agentName: agents.name,
      agentTitle: agentTitleSql(),
      channelId: channelMembers.channelId,
      description: sql<
        string | null
      >`coalesce(nullif(${channelMembers.description}, ''), ${agents.description})`,
      label: channelMembers.name,
      memberId: channelMembers.id,
    })
    .from(channelMembers)
    .innerJoin(agents, eq(agents.id, channelMembers.agentId))
    .where(
      and(
        inArray(
          channelMembers.channelId,
          rows.map(({ channel }) => channel.id),
        ),
        eq(channelMembers.actorType, 'agent'),
        eq(channelMembers.status, 'active'),
      ),
    )
    .orderBy(channelMembers.createdAt);

  const agentsOf = new Map<
    string,
    Array<{ agentId: string; description: string | null; memberId: string; name: string }>
  >();
  for (const member of members) {
    const list = agentsOf.get(member.channelId) ?? [];
    list.push({
      agentId: member.agentId!,
      description: member.description,
      memberId: member.memberId,
      // The member label is how the Channel names it, and what `@Name` in a message matches.
      name:
        member.label ||
        agentDisplayName({ name: member.agentName, title: member.agentTitle }, 'Agent'),
    });
    agentsOf.set(member.channelId, list);
  }
  return rows.map(({ channel }) => ({ agents: agentsOf.get(channel.id) ?? [], channel }));
};
