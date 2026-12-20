import type { UIChatMessage } from '@lobechat/types';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, exists, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';

import { MessageModel } from '@/database/models/message';
import { viewerGrant } from '@/database/models/personalResourceViewer';
import { conversationShares, messages, personalResourceViewers, topics } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { notShareVisitorTopic } from '@/database/utils/shareVisitor';
import { notTrashed } from '@/database/utils/softDelete';
import { notChannelTopic } from '@/database/utils/topicVisibility';
import { sharedTopicText } from '@/server/routers/lambda/_helpers/sharedTopicText';

interface ShareTarget {
  answerId?: string;
  id: string;
}

const personalTopic = () =>
  and(
    isNull(topics.workspaceId),
    notTrashed(topics.isDeleted),
    notShareVisitorTopic(),
    notChannelTopic(),
  );

const matchTarget = ({ id, answerId }: ShareTarget) =>
  and(
    eq(conversationShares.topicId, id),
    answerId ? eq(conversationShares.answerId, answerId) : isNull(conversationShares.answerId),
  );

const liveShare = (db: LobeChatDatabase) =>
  and(
    personalTopic(),
    or(
      isNull(conversationShares.answerId),
      exists(
        db
          .select({ one: sql`1` })
          .from(messages)
          .where(
            and(
              eq(messages.id, conversationShares.answerId),
              eq(messages.topicId, topics.id),
              eq(messages.userId, topics.userId),
              notTrashed(messages.isDeleted),
            ),
          ),
      ),
    ),
  );

export const requireConversationShareTarget = async (
  db: LobeChatDatabase,
  userId: string,
  target: ShareTarget,
) => {
  const [topic] = await db
    .select({ title: topics.title })
    .from(topics)
    .where(and(eq(topics.id, target.id), eq(topics.userId, userId), personalTopic()));
  if (!topic) throw new TRPCError({ code: 'NOT_FOUND' });
  if (target.answerId) {
    const [answer] = await db
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(
          eq(messages.id, target.answerId),
          eq(messages.topicId, target.id),
          eq(messages.userId, userId),
          eq(messages.role, 'assistant'),
          isNull(messages.workspaceId),
          notTrashed(messages.isDeleted),
        ),
      );
    if (!answer) throw new TRPCError({ code: 'NOT_FOUND' });
  }
  return topic;
};

export const getConversationShare = async (db: LobeChatDatabase, target: ShareTarget) => {
  const [share] = await db
    .select({ id: conversationShares.id, visibility: conversationShares.visibility })
    .from(conversationShares)
    .where(matchTarget(target));
  return share;
};

export const createConversationShare = async (
  db: LobeChatDatabase,
  userId: string,
  target: ShareTarget,
) => {
  const topic = await requireConversationShareTarget(db, userId, target);
  const existing = await getConversationShare(db, target);
  if (existing) return existing;

  const model = new MessageModel(db, userId);
  const transcript: UIChatMessage[] = [];
  let offset = 0;
  while (true) {
    const { items, total } = await model.queryTopicTranscript({
      limit: 1000,
      offset,
      topicId: target.id,
    });
    transcript.push(
      ...items.map((item) => ({
        agentId: item.agentId ?? undefined,
        content: item.content ?? '',
        createdAt: item.createdAt.getTime(),
        error: item.error ?? undefined,
        id: item.id,
        metadata: item.metadata ?? undefined,
        messageGroupId: item.messageGroupId ?? undefined,
        parentId: item.parentId ?? undefined,
        role: item.role as UIChatMessage['role'],
        threadId: item.threadId ?? undefined,
        tool_call_id: item.toolCallId ?? undefined,
        tools: item.tools ?? undefined,
        updatedAt: item.createdAt.getTime(),
      })),
    );
    offset += items.length;
    if (offset >= total || items.length === 0) break;
  }

  const answer = target.answerId ? transcript.find(({ id }) => id === target.answerId) : undefined;
  const threadId = answer ? answer.threadId : undefined;
  const content = sharedTopicText(
    transcript.filter((item) => item.threadId === threadId),
    target.answerId,
  );
  if (!content) throw new TRPCError({ code: 'BAD_REQUEST', message: 'No shareable messages' });

  const [created] = await db
    .insert(conversationShares)
    .values({
      answerId: target.answerId,
      content,
      title: answer
        ? transcript
            .find(({ id }) => id === answer.parentId)
            ?.content.trim()
            .split('\n')[0]
            .slice(0, 100) || null
        : topic.title,
      topicId: target.id,
    })
    .onConflictDoNothing()
    .returning({ id: conversationShares.id, visibility: conversationShares.visibility });
  const share = created ?? (await getConversationShare(db, target));
  if (!share) throw new TRPCError({ code: 'NOT_FOUND' });
  return share;
};

export const setConversationShareVisibility = async (
  db: LobeChatDatabase,
  shareId: string,
  visibility: 'link' | 'private',
) => {
  const [share] = await db
    .update(conversationShares)
    .set({ visibility })
    .where(eq(conversationShares.id, shareId))
    .returning({ id: conversationShares.id, visibility: conversationShares.visibility });
  return share;
};

export const readConversationShare = async (
  db: LobeChatDatabase,
  shareId: string,
  viewerId?: string,
) => {
  if (!z.uuid().safeParse(shareId).success) return;

  const isPublic = eq(conversationShares.visibility, 'link');
  const allowed = viewerId
    ? or(
        isPublic,
        eq(topics.userId, viewerId),
        exists(
          db
            .select({ one: sql`1` })
            .from(personalResourceViewers)
            .where(viewerGrant('conversation', conversationShares.id, topics.userId, viewerId)),
        ),
      )
    : isPublic;

  const [share] = await db
    .select({
      answerId: conversationShares.answerId,
      content: conversationShares.content,
      title: conversationShares.title,
    })
    .from(conversationShares)
    .innerJoin(topics, eq(topics.id, conversationShares.topicId))
    .where(and(eq(conversationShares.id, shareId), liveShare(db), allowed));
  return share;
};

export const conversationsSharedWith = (db: LobeChatDatabase, viewerId: string) =>
  db
    .select({
      answerId: conversationShares.answerId,
      id: conversationShares.id,
      title: conversationShares.title,
    })
    .from(personalResourceViewers)
    .innerJoin(
      conversationShares,
      eq(conversationShares.id, personalResourceViewers.conversationShareId),
    )
    .innerJoin(topics, eq(topics.id, conversationShares.topicId))
    .where(
      and(
        eq(personalResourceViewers.viewerId, viewerId),
        eq(personalResourceViewers.ownerId, topics.userId),
        liveShare(db),
      ),
    )
    .orderBy(desc(conversationShares.createdAt));
