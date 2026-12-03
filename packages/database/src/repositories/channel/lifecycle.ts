import { and, eq } from 'drizzle-orm';

import { TrashModel } from '../../models/trash';
import {
  type ChannelItem,
  type ChannelJobItem,
  channelMessages,
  channels,
  channelThreads,
} from '../../schemas';
import type { LobeChatDatabase, Transaction } from '../../types';
import { trashStamp } from '../../utils/softDelete';
import type { ChannelScope } from './access';
import { findThread } from './delivery';
import { ChannelError } from './error';
import { stopScope } from './stop';
import { audit } from './transaction';

/** Recycle-bin row title: the start of the thread's root message. */
const CHANNEL_THREAD_TITLE_LENGTH = 120;

export const archiveChannel = async (
  tx: Transaction,
  channelId: string,
  channel: ChannelItem,
): Promise<ChannelJobItem[]> => {
  const writers = await stopScope(tx, channelId, { all: true });
  if (channel.status !== 'archived') {
    await tx.update(channels).set({ status: 'archived' }).where(eq(channels.id, channelId));
    await audit(tx, channelId, 'archived', channelId);
  }
  return writers;
};

export const unarchiveChannel = async (
  tx: Transaction,
  channelId: string,
  channel: ChannelItem,
): Promise<void> => {
  if (channel.status === 'active') return;
  await tx.update(channels).set({ status: 'active' }).where(eq(channels.id, channelId));
  await audit(tx, channelId, 'unarchived', channelId);
};

export const archiveChannelThread = async (
  tx: Transaction,
  channelId: string,
  threadId: string,
): Promise<ChannelJobItem[]> => {
  const thread = await findThread(tx, channelId, threadId);
  const writers = await stopScope(tx, channelId, { threadId });
  if (thread?.status !== 'archived') {
    await tx
      .update(channelThreads)
      .set({ status: 'archived' })
      .where(eq(channelThreads.id, threadId));
    await audit(tx, channelId, 'thread_archived', threadId);
  }
  return writers;
};

export const unarchiveChannelThread = async (
  tx: Transaction,
  channelId: string,
  threadId: string,
): Promise<void> => {
  const thread = await findThread(tx, channelId, threadId);
  if (thread?.status === 'active') return;
  await tx.update(channelThreads).set({ status: 'active' }).where(eq(channelThreads.id, threadId));
  await audit(tx, channelId, 'thread_unarchived', threadId);
};

export const trashChannel = async (
  db: LobeChatDatabase,
  tx: Transaction,
  scope: ChannelScope,
  channelId: string,
  channel: ChannelItem,
): Promise<ChannelJobItem[]> => {
  const writers = await stopScope(tx, channelId, { all: true });
  if (!channel.isDeleted) {
    const deletedAt = new Date();
    await tx.update(channels).set(trashStamp(deletedAt)).where(eq(channels.id, channelId));
    await new TrashModel(db, scope.userId, scope.workspaceId ?? undefined).register(
      {
        deletedAt,
        root: {
          projectId: channel.projectId,
          resourceId: channel.id,
          resourceType: 'channel',
          title: channel.title,
        },
      },
      tx,
    );
    await audit(tx, channelId, 'trashed', channelId);
  }
  return writers;
};

export const trashChannelThread = async (
  db: LobeChatDatabase,
  tx: Transaction,
  scope: ChannelScope,
  channelId: string,
  channel: ChannelItem,
  threadId: string,
): Promise<void> => {
  const [row] = await tx
    .select({ root: channelMessages.content, thread: channelThreads })
    .from(channelThreads)
    .innerJoin(
      channelMessages,
      and(
        eq(channelMessages.channelId, channelThreads.channelId),
        eq(channelMessages.id, channelThreads.rootMessageId),
      ),
    )
    .where(and(eq(channelThreads.channelId, channelId), eq(channelThreads.id, threadId)));
  if (!row) throw new ChannelError('NOT_FOUND', 'Thread not found');
  // A retry after a scheduling failure must still be authorized, but must not
  // repeat the stamp or release a writer before the coordinator confirms exit.
  if (row.thread.isDeleted) return;
  await stopScope(tx, channelId, { threadId });
  const deletedAt = new Date();
  await tx.update(channelThreads).set(trashStamp(deletedAt)).where(eq(channelThreads.id, threadId));
  await new TrashModel(db, scope.userId, scope.workspaceId ?? undefined).register(
    {
      deletedAt,
      root: {
        meta: { parentTitle: channel.title },
        projectId: channel.projectId,
        resourceId: threadId,
        resourceType: 'channelThread',
        title: row.root.trim().slice(0, CHANNEL_THREAD_TITLE_LENGTH) || null,
      },
    },
    tx,
  );
  await audit(tx, channelId, 'thread_trashed', threadId);
};
