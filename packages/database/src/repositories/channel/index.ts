import type { ChannelMemberConfig, ChannelVisibility } from '@lobechat/types';
import { and, eq } from 'drizzle-orm';

import type { ChannelJobItem, ChannelMessageItem } from '../../schemas';
import { channelJobs, channelMembers, channelMessages, channels } from '../../schemas';
import type { LobeChatDatabase, Transaction } from '../../types';
import { normalizeWorkspaceId } from '../../utils/workspace';
import {
  type ChannelScope,
  findDirectChannel,
  hasRole,
  membershipWhere,
  readMemberAccess,
} from './access';
import type { ChannelAddAgentInput } from './agent';
import { addAgentMember, memberEnvironment, requireAgentMember, sharedAgentView } from './agent';
import { openAgentPair } from './agentPair';
import type { ChannelContacts } from './contacts';
import { noChannelContacts } from './contacts';
import {
  createChannel,
  type CreateChannelParams,
  createGroupFromDirectChannel,
  type CreateGroupFromDirectParams,
} from './create';
import { deleteMessage } from './delete';
import { editMessage } from './edit';
import { ChannelError } from './error';
import { syncMemberGrant } from './grants';
import {
  archiveChannel,
  archiveChannelThread,
  trashChannel,
  trashChannelThread,
  unarchiveChannel,
  unarchiveChannelThread,
} from './lifecycle';
import { listChannelDirectory, listChannels } from './list';
import { leaveChannel, removeChannelMember, setChannelMemberRole } from './membership';
import { setMemberMuted } from './mute';
import { setNotificationsMuted } from './notificationMute';
import { openPeerConversation } from './peer';
import { addChannelUser, channelUserCandidates, newChannelUserCandidates } from './people';
import type { ChannelAgentPostInput } from './post';
import { postAgentMessage } from './post';
import { findOpenChannel, joinOpenChannel, readOpenChannel } from './projectAccess';
import { joinPublicChannel, listJoinableChannels } from './publicAccess';
import { type ChannelRetryMode, retryJob } from './retry';
import { retryRouting } from './routing';
import { type ChannelSearchOptions, searchChannelMessages } from './search';
import { ChannelSectionRepository } from './sections';
import type { ChannelSendInput } from './send';
import { sendMessage } from './send';
import type { ChannelStopScope } from './stop';
import { stopScope } from './stop';
import { audit, lockChannel } from './transaction';
import type { ChannelAccess, ChannelAgentPairAccess, ChannelWriteOptions } from './types';
import { createChannelThread, readChannelView, viewerJobs } from './view';
import {
  readWakeConfig,
  replaceChannelWake,
  replaceMemberWake,
  wakeRecordScope,
  withMemberWake,
} from './wake';

export type { ChannelAddAgentInput } from './agent';
export { memberEnvironment } from './agent';
export { channelAttachments } from './attachments';
export {
  CHANNEL_ROUTING_BATCH_SIZE,
  CHANNEL_ROUTING_LEASE_MS,
  ChannelRoutingRepository,
} from './ChannelRoutingRepository';
export type {
  ChannelClaim,
  ChannelClaimOptions,
  ChannelRoutedDevice,
  ChannelRoutedDeviceInput,
} from './claim';
export type { ChannelContacts } from './contacts';
export { noChannelContacts } from './contacts';
export * from './displayTitle';
export type { ChannelErrorCode } from './error';
export { ChannelError } from './error';
export { ChannelExecutionRepository } from './execution';
export { ChannelHistoryRepository } from './history';
export { projectChannelIds, removeAgentFromProjectChannels } from './membership';
export type {
  ChannelCoAddressedAgent,
  ChannelOpeningCandidate,
  ChannelOpeningDecision,
} from './opening';
export type { ChannelAgentPostInput } from './post';
export type { ChannelReplyErrorDraft, ChannelReplyErrorFacts } from './replyError';
export type { ChannelRetryMode } from './retry';
export type { AppliedChannelRouting, ChannelRoutingDecision } from './routing';
export { ChannelSectionRepository } from './sections';
export type { ChannelSendInput } from './send';
export type { ChannelStopScope } from './stop';
export type { ChannelAccess, ChannelAgentPairAccess, ChannelWriteOptions } from './types';
export { channelAgentPairKey } from './types';
export type { ChannelWorktreeCandidate } from './worktree';

/**
 * Membership-scoped access to channels.
 *
 * A caller reaches a channel only through its own active human member row, in the current
 * scope (personal, or the given workspace). Every write runs inside `write`, which holds the
 * `channels` row lock so mutations of one channel serialize in a transaction.
 */
export class ChannelRepository {
  private readonly scope: ChannelScope;
  private readonly workspaceId: string | null;
  /** The caller's own sidebar sections in this scope. */
  readonly sections: ChannelSectionRepository;

  constructor(
    private readonly db: LobeChatDatabase,
    private readonly userId: string,
    workspaceId?: string | null,
    /** Who counts as a contact for one-on-one and personal-group checks; nobody by default. */
    private readonly contacts: ChannelContacts = noChannelContacts,
  ) {
    this.workspaceId = normalizeWorkspaceId(workspaceId);
    this.scope = { userId, workspaceId: this.workspaceId };
    this.sections = new ChannelSectionRepository(db, userId, this.workspaceId);
  }

  /** Opens the unique direct conversation, or creates a group with its initial members. */
  create = (params: CreateChannelParams) =>
    createChannel(this.db, this.scope, this.contacts, params);

  /**
   * Inviting into a direct conversation starts a group instead, and the direct conversation stays
   * as it is. The group holds its person and Agent, the Agent keeping its channel-local
   * environment, joined by the invited Agents and people.
   */
  createGroupFromDirect = (channelId: string, params: CreateGroupFromDirectParams) =>
    this.write(
      channelId,
      (tx, { channel: direct }) =>
        createGroupFromDirectChannel(tx, this.scope, this.contacts, direct, params),
      { minRole: 'admin' },
    );

  /** Adds a usable Agent reference; a missing reference is allowed only for retained history. */
  addAgent = async (channelId: string, input: ChannelAddAgentInput) =>
    this.write(channelId, (tx, { channel, member }) => addAgentMember(tx, channel, member, input), {
      minRole: 'admin',
    });

  /** The channel-local device and directory of one Agent member. */
  agentEnvironment = async (channelId: string, memberId: string) =>
    this.write(
      channelId,
      async (tx) => {
        const member = await requireAgentMember(tx, channelId, memberId);
        // The device owner is routing data, not something the editor chooses.
        const { deviceId, workingDirectory } = memberEnvironment(member.config);
        return { agentId: member.agentId, deviceId, workingDirectory };
      },
      { minRole: 'admin' },
    );

  /**
   * Replaces one Agent member's channel-local environment. Claimed jobs keep the
   * environment frozen in their execution config; later claims use the new one.
   */
  updateAgentEnvironment = async (
    channelId: string,
    memberId: string,
    config: ChannelMemberConfig,
  ) =>
    this.write(
      channelId,
      async (tx, access) => {
        const current = await requireAgentMember(tx, channelId, memberId);
        const [member] = await tx
          .update(channelMembers)
          // The environment is replaced; the member's reply strategy is not part of it.
          .set({
            config: withMemberWake(
              memberEnvironment(config),
              current.config?.wake,
              current.config?.muted,
            ),
          })
          .where(eq(channelMembers.id, memberId))
          .returning();
        await audit(tx, channelId, 'member_environment_changed', memberId);
        await syncMemberGrant(tx, access.channel, member, access.member);
        return member;
      },
      { minRole: 'admin' },
    );

  /**
   * The channel's reply strategy and each active Agent member's own, as stored (not parsed):
   * `null` means the defaults apply. Validation belongs to the shared wake schema in the caller.
   */
  wakeConfig = async (channelId: string) =>
    this.write(channelId, (tx, { channel }) => readWakeConfig(tx, channel), { minRole: 'admin' });

  /**
   * Whose records one Agent member's wake decisions are filed under: its Agent's owner, in the
   * channel's workspace. `null` when the Agent has no owner left to file them under.
   */
  memberWakeRecordScope = async (channelId: string, memberId: string) =>
    this.write(channelId, (tx, { channel }) => wakeRecordScope(tx, channel, memberId), {
      minRole: 'admin',
    });

  /** Replaces the channel's reply strategy; `null` returns it to the defaults. */
  updateChannelWakeConfig = async (channelId: string, wake: Record<string, unknown> | null) =>
    this.write(channelId, (tx, { channel }) => replaceChannelWake(tx, channel, wake), {
      minRole: 'admin',
    });

  /**
   * Replaces one Agent member's own reply strategy over the channel's; `null` removes it. Its
   * environment is kept as it is.
   */
  updateMemberWakeConfig = async (
    channelId: string,
    memberId: string,
    wake: Record<string, unknown> | null,
  ) =>
    this.write(channelId, (tx) => replaceMemberWake(tx, channelId, memberId, wake), {
      minRole: 'admin',
    });

  rename = async (channelId: string, title: string) =>
    this.write(
      channelId,
      async (tx, { channel }) => {
        const next = title.trim();
        if (!next) throw new ChannelError('BAD_REQUEST', 'A channel name is required');
        if (next === channel.title) return channel;
        const [renamed] = await tx
          .update(channels)
          .set({ title: next })
          .where(eq(channels.id, channelId))
          .returning();
        await audit(tx, channelId, 'renamed', channelId);
        return renamed;
      },
      { minRole: 'admin' },
    );

  /**
   * Who in the workspace can find a group Channel: `public` lists it for every workspace member
   * to join, `private` only for the people already in it. Members keep their access either way.
   */
  updateVisibility = async (channelId: string, visibility: ChannelVisibility) =>
    this.write(
      channelId,
      async (tx, { channel }) => {
        if (channel.agentId || channel.peerUserId || !channel.workspaceId)
          throw new ChannelError('BAD_REQUEST', 'Only a workspace group channel can be public');
        if (channel.visibility === visibility) return channel;
        const [updated] = await tx
          .update(channels)
          .set({ visibility })
          .where(eq(channels.id, channelId))
          .returning();
        await audit(tx, channelId, 'visibility_changed', channelId, { visibility });
        return updated;
      },
      { minRole: 'admin' },
    );

  /** Public group Channels in this workspace the caller has not joined, newest first. */
  listJoinable = async (search?: string) =>
    listJoinableChannels(this.db, this.userId, this.workspaceId, search);

  /**
   * Joins a group Channel the caller can see without belonging to it, or returns their membership
   * when they already belong: an open project Channel (see {@link joinOpenChannel}), else a public
   * one of this workspace.
   */
  join = async (channelId: string): Promise<ChannelAccess> => {
    try {
      return await this.write(channelId, async (_tx, access) => access, { joinOpen: true });
    } catch (error) {
      if (!(error instanceof ChannelError) || error.code !== 'NOT_FOUND') throw error;
    }
    return joinPublicChannel(this.db, this.userId, this.workspaceId, channelId);
  };

  addUser = async (channelId: string, userId: string) =>
    this.write(channelId, (tx, access) => addChannelUser(tx, this.contacts, access, userId), {
      minRole: 'admin',
    });

  /** Removes a person or an Agent; returns the writers still to stop. See {@link removeChannelMember}. */
  removeMember = async (channelId: string, memberId: string): Promise<ChannelJobItem[]> =>
    this.write(channelId, (tx, access) => removeChannelMember(tx, access, memberId), {
      allowArchived: true,
      minRole: 'admin',
    });

  /** The owner makes a person an admin or a plain member. See {@link setChannelMemberRole}. */
  setMemberRole = async (channelId: string, memberId: string, role: 'admin' | 'member') =>
    this.write(channelId, (tx, access) => setChannelMemberRole(tx, access, memberId, role), {
      minRole: 'owner',
    });

  /**
   * The caller leaves a group Channel. See {@link leaveChannel}. `readable` says whether they can
   * still open it: only an active open project Channel stays readable without a seat.
   */
  leave = async (channelId: string): Promise<{ readable: boolean }> =>
    this.write(
      channelId,
      async (tx, access) => {
        await leaveChannel(tx, access);
        const open = await findOpenChannel(tx, this.userId, this.workspaceId, channelId);
        return { readable: !!open };
      },
      { allowArchived: true },
    );

  /** People a new Channel in this scope can start with. */
  newChannelUserCandidates = async (search?: string) =>
    this.db.transaction((tx) =>
      newChannelUserCandidates(tx, this.contacts, this.workspaceId, this.userId, search),
    );

  userCandidates = async (channelId: string, search?: string) =>
    this.write(
      channelId,
      (tx, access) => channelUserCandidates(tx, this.contacts, access, search),
      {
        minRole: 'admin',
      },
    );

  /** Messages in a Channel the caller can read, its live Threads included, matching `query`. */
  searchMessages = async (channelId: string, options: ChannelSearchOptions) => {
    const access = await this.findAccess(channelId);
    return this.db.transaction(async (tx) => {
      const readable = access
        ? !access.channel.isDeleted
        : !!(await findOpenChannel(tx, this.userId, this.workspaceId, channelId));
      if (!readable) throw new ChannelError('NOT_FOUND', 'Channel not found');
      return searchChannelMessages(tx, channelId, options);
    });
  };

  /** Takes no channel lock, so a busy Channel's sends and job updates never queue a read. */
  detail = async (channelId: string, options?: Parameters<typeof readChannelView>[2]) => {
    const view = await this.db.transaction(async (tx) => {
      const access = await readMemberAccess(tx, this.scope, channelId);
      if (!access) return;
      if (access.channel.isDeleted) throw new ChannelError('NOT_FOUND', 'Channel not found');
      const admin = hasRole(access.member.role, 'admin');
      const notificationsMuted = access.member.metadata?.notificationsMuted === true;
      const channelView = await readChannelView(tx, channelId, options, this.userId);
      const shared = await sharedAgentView(tx, access.channel, this.userId);
      return {
        channel: { ...access.channel, canDelete: admin, notificationsMuted, ...shared.channel },
        joined: true,
        sharedAgentOwner: shared.owner,
        ...channelView,
        // Mirrors `stop`: the requester or an admin.
        jobs: viewerJobs(channelView.jobs, this.userId, (id) => admin || id === access.member.id),
      };
    });
    return view ?? readOpenChannel(this.db, this.userId, this.workspaceId, channelId, options);
  };

  createThread = async (channelId: string, input: Parameters<typeof createChannelThread>[2]) =>
    this.write(channelId, (tx) => createChannelThread(tx, channelId, input), { joinOpen: true });

  markRead = async (channelId: string, sequence: number) =>
    this.write(
      channelId,
      async (tx, { channel, member }) => {
        const lastReadSequence = Math.max(
          member.lastReadSequence ?? 0,
          Math.min(sequence, channel.sequence),
        );
        await tx
          .update(channelMembers)
          .set({ lastReadSequence })
          .where(eq(channelMembers.id, member.id));
        return lastReadSequence;
      },
      { allowArchived: true, allowTrashed: true },
    );

  /** Turns the caller's own push notifications for the conversation off or on. */
  setNotificationsMuted = async (channelId: string, muted: boolean) =>
    this.write(
      channelId,
      (tx, { member }) =>
        setNotificationsMuted(tx, { memberId: member.id, userId: this.userId }, muted),
      { allowArchived: true, allowTrashed: true },
    );

  /** Pins the conversation atop the caller's own list (joining an open one), or unpins it. */
  setPinned = async (channelId: string, pinned: boolean) =>
    this.write(
      channelId,
      async (tx, { member }) => {
        const pinnedAt = pinned ? (member.pinnedAt ?? new Date()) : null;
        await tx.update(channelMembers).set({ pinnedAt }).where(eq(channelMembers.id, member.id));
        return pinnedAt;
      },
      { allowArchived: true, allowTrashed: true, joinOpen: pinned },
    );

  /**
   * Files the conversation under one of the caller's own sections (joining an open one), or back
   * into its built-in section with `null`; nobody else sees it.
   */
  moveToSection = async (channelId: string, sectionId: string | null) =>
    this.write(
      channelId,
      async (tx, { member }) => {
        if (sectionId) await this.sections.assertOwned(tx, sectionId);
        await tx.update(channelMembers).set({ sectionId }).where(eq(channelMembers.id, member.id));
        return sectionId;
      },
      { allowArchived: true, allowTrashed: true, joinOpen: sectionId !== null },
    );

  /**
   * Hides the conversation from the caller's own list, or shows it again; the next message
   * brings it back by itself.
   */
  setHidden = async (channelId: string, hidden: boolean) =>
    this.write(
      channelId,
      async (tx, { member }) => {
        await tx.update(channelMembers).set({ hidden }).where(eq(channelMembers.id, member.id));
        return hidden;
      },
      { allowArchived: true, allowTrashed: true },
    );

  /**
   * Channels the caller belongs to in the current scope, newest first. Archived ones are
   * included with their `status`, so they stay readable outside the active list. Active open
   * project Channels the caller has not joined follow with `joined: false`. A conversation
   * between two Agents is left out: it opens from the report where the asking began.
   */
  list = () => listChannels(this.db, this.scope);

  /**
   * The caller's one-on-one conversation with another person in this scope, opened by either of
   * them: with a mutual contact in the personal space, with a fellow member in a workspace. An
   * existing conversation opens as it is, trashed or not.
   */
  openPeer = (peerUserId: string, title: string): Promise<ChannelAccess> =>
    this.db.transaction((tx) =>
      openPeerConversation(tx, this.contacts, {
        peerUserId,
        title,
        userId: this.userId,
        workspaceId: this.workspaceId,
      }),
    );

  /** The conversation in which one of the caller's Agents asks another. See {@link openAgentPair}. */
  openAgentPair = (params: Parameters<typeof openAgentPair>[2]): Promise<ChannelAgentPairAccess> =>
    this.db.transaction((tx) =>
      openAgentPair(tx, { userId: this.userId, workspaceId: this.workspaceId }, params),
    );

  /**
   * The caller's active Channels with their active Agent members, newest first: where the caller
   * can address another Agent. Archived and trashed Channels are left out, since nothing posted
   * there is answered.
   */
  directory = () => listChannelDirectory(this.db, this.scope);

  /** Read access. Returns undefined when the channel is missing or the caller is no member. */
  findAccess = async (channelId: string): Promise<ChannelAccess | undefined> => {
    const [row] = await this.db
      .select({ channel: channels, member: channelMembers })
      .from(channels)
      .innerJoin(channelMembers, eq(channelMembers.channelId, channels.id))
      .where(and(eq(channels.id, channelId), membershipWhere(this.scope)))
      .limit(1);

    return row;
  };

  /** The caller's direct conversation with an Agent in this scope, trashed or not. */
  findDirectAccess = (agentId: string): Promise<ChannelAccess | undefined> =>
    findDirectChannel(this.db, this.scope, agentId);

  /**
   * Runs `fn` while holding the channel row lock, after checking that the caller is an
   * active member with at least `minRole` (default `member`).
   */
  write = async <T>(
    channelId: string,
    fn: (tx: Transaction, access: ChannelAccess) => Promise<T>,
    options: ChannelWriteOptions = {},
  ): Promise<T> =>
    this.db.transaction(async (tx) => {
      await lockChannel(tx, channelId);

      // Read membership only after the lock: a removal or demotion committed by the previous
      // lock holder must be visible here, not the snapshot from before the wait.
      let access: ChannelAccess | undefined = await readMemberAccess(tx, this.scope, channelId);
      if (!access && options.joinOpen) {
        // Joining is itself a write, so a trashed or archived Channel stays closed to newcomers.
        const open = await findOpenChannel(tx, this.userId, this.workspaceId, channelId);
        if (open) access = await joinOpenChannel(tx, open, this.userId);
      }
      if (!access) throw new ChannelError('NOT_FOUND', 'Channel not found');

      const minRole = options.minRole ?? 'member';
      if (!hasRole(access.member.role, minRole))
        throw new ChannelError('FORBIDDEN', `Requires the ${minRole} role in this channel`);
      if (access.channel.isDeleted && !options.allowTrashed)
        throw new ChannelError('CONFLICT', 'Channel is in the trash');
      if (access.channel.status === 'archived' && !options.allowArchived)
        throw new ChannelError('CONFLICT', 'Channel is archived');

      return fn(tx, access);
    });

  /**
   * Posts what an Agent member wrote outside any job into a Channel the caller belongs to.
   * See {@link postAgentMessage}.
   */
  postAgentMessage = async (
    channelId: string,
    input: ChannelAgentPostInput,
  ): Promise<ChannelMessageItem> =>
    this.write(channelId, (tx) => postAgentMessage(tx, channelId, input));

  /** Posts a message as the caller. See {@link sendMessage} for routing. */
  /** Sending into an open project Channel joins it first. */
  send = async (channelId: string, input: ChannelSendInput): Promise<ChannelMessageItem> =>
    this.write(channelId, (tx, access) => sendMessage(tx, access, input, this.contacts), {
      joinOpen: true,
    });

  /**
   * Stops one job (its requester or an admin) or a branch: everything for admins, only the
   * caller's own requests for members. Returns the jobs whose writer is still held; the
   * caller must stop them physically.
   */
  stop = async (channelId: string, scope: ChannelStopScope): Promise<ChannelJobItem[]> =>
    this.write(
      channelId,
      async (tx, { member }) => {
        const admin = hasRole(member.role, 'admin');
        if ('jobId' in scope && !admin) {
          const [job] = await tx
            .select({ requesterMemberId: channelJobs.requesterMemberId })
            .from(channelJobs)
            .where(and(eq(channelJobs.channelId, channelId), eq(channelJobs.id, scope.jobId)));
          if (job && job.requesterMemberId !== member.id)
            throw new ChannelError('FORBIDDEN', 'Only the requester or an admin can stop this job');
        }
        return stopScope(
          tx,
          channelId,
          scope,
          'threadId' in scope && !admin ? { memberId: member.id, userId: this.userId } : undefined,
        );
      },
      { allowArchived: true, allowTrashed: true },
    );

  /**
   * Archive: keep the channel for good, readable but closed to messages and Agent work. Stops
   * everything in it like a deletion and keeps receipts until the coordinator confirms exit.
   */
  archive = async (channelId: string): Promise<ChannelJobItem[]> =>
    this.write(channelId, (tx, { channel }) => archiveChannel(tx, channelId, channel), {
      allowArchived: true,
      minRole: 'admin',
    });

  /** Reopens an archived channel. Work stopped by the archive stays stopped. */
  unarchive = async (channelId: string): Promise<void> =>
    this.write(channelId, (tx, { channel }) => unarchiveChannel(tx, channelId, channel), {
      allowArchived: true,
      minRole: 'admin',
    });

  /** Archive a branch: its history stays readable, but it takes no replies and leaves Agent context. */
  archiveThread = async (channelId: string, threadId: string): Promise<ChannelJobItem[]> =>
    this.write(channelId, (tx) => archiveChannelThread(tx, channelId, threadId), {
      minRole: 'admin',
    });

  unarchiveThread = async (channelId: string, threadId: string): Promise<void> =>
    this.write(channelId, (tx) => unarchiveChannelThread(tx, channelId, threadId), {
      minRole: 'admin',
    });

  /** Soft-delete under the same lock as dispatch/publication; retain receipts until exit. */
  remove = async (channelId: string): Promise<ChannelJobItem[]> =>
    this.write(
      channelId,
      (tx, { channel }) => trashChannel(this.db, tx, this.scope, channelId, channel),
      { allowArchived: true, allowTrashed: true, minRole: 'admin' },
    );

  /**
   * Move a branch to the recycle bin. Its messages and job receipts stay intact for restore;
   * the thread is registered as its own root, like a message under a topic.
   */
  removeThread = async (channelId: string, threadId: string): Promise<void> =>
    this.write(
      channelId,
      (tx, { channel }) =>
        trashChannelThread(this.db, tx, this.scope, channelId, channel, threadId),
      { minRole: 'admin' },
    );

  /** Mutes or unmutes an Agent member; see `setMemberMuted`. Returns writers to stop. */
  setMemberMuted = async (channelId: string, memberId: string, muted: boolean) =>
    this.write(channelId, (tx, { channel }) => setMemberMuted(tx, channel, memberId, muted), {
      minRole: 'admin',
    });
  /** Rewrites the text of the caller's own message; see `editMessage`. */
  editMessage = async (channelId: string, messageId: string, content: string) =>
    this.write(channelId, (tx) => editMessage(tx, channelId, this.userId, messageId, content));

  /** Deletes the caller's own message, or any as an admin; see `deleteMessage`. */
  deleteMessage = async (channelId: string, messageId: string): Promise<ChannelJobItem[]> =>
    this.write(channelId, (tx, { member }) =>
      deleteMessage(
        tx,
        channelId,
        { admin: hasRole(member.role, 'admin'), userId: this.userId },
        messageId,
      ),
    );

  /** Sends an unassigned message back to the decision model. Its author or an admin may retry. */
  retryRouting = async (channelId: string, messageId: string): Promise<ChannelMessageItem> =>
    this.write(channelId, async (tx, { member }) => {
      if (!hasRole(member.role, 'admin')) {
        const [message] = await tx
          .select({ userId: channelMessages.userId })
          .from(channelMessages)
          .where(and(eq(channelMessages.channelId, channelId), eq(channelMessages.id, messageId)));
        if (message && message.userId !== member.userId)
          throw new ChannelError('FORBIDDEN', 'Only the author or an admin can retry routing');
      }
      return retryRouting(tx, channelId, messageId);
    });

  /** Queues a failed reply again, like a stop only by its requester or an admin. */
  retryJob = async (
    channelId: string,
    jobId: string,
    mode: ChannelRetryMode = 'retry',
  ): Promise<ChannelJobItem> =>
    this.write(channelId, (tx, { member }) =>
      retryJob(tx, channelId, jobId, mode, hasRole(member.role, 'admin') ? undefined : member.id),
    );
}
