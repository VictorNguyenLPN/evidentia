// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { messages, topics, users } from '@/database/schemas';
import { readConversationShare } from '@/server/services/conversationShare';

import { cleanupTestUser, createTestUser } from './__tests__/integration/setup';
import { personalResourceShareRouter } from './personalResourceShare';

const db = await getTestDB();
vi.mock('@/database/core/dbAdaptor', () => ({ getServerDB: () => db }));

const testUsers: string[] = [];
const user = async () => {
  const id = await createTestUser(db);
  testUsers.push(id);
  return id;
};

afterEach(async () => {
  for (const id of testUsers.splice(0)) await cleanupTestUser(db, id);
});

describe('conversation shares', () => {
  it('isolates each conversation and QA share, with independent link and account access', async () => {
    const [ownerId, viewerId, outsiderId] = await Promise.all([user(), user(), user()]);
    const email = `${viewerId}@example.test`;
    await db
      .update(users)
      .set({ email, emailVerified: true, normalizedEmail: email })
      .where(eq(users.id, viewerId));
    const [topic] = await db
      .insert(topics)
      .values({ title: 'Private chat title', userId: ownerId })
      .returning();
    const [otherTopic] = await db
      .insert(topics)
      .values({ title: 'Other chat', userId: ownerId })
      .returning();

    const transcript = [
      { content: 'First question', id: `${topic.id}-q1`, role: 'user', topicId: topic.id },
      {
        content: '**First answer**',
        id: `${topic.id}-a1`,
        parentId: `${topic.id}-q1`,
        role: 'assistant',
        topicId: topic.id,
      },
      {
        content: 'Second question',
        id: `${topic.id}-q2`,
        parentId: `${topic.id}-a1`,
        role: 'user',
        topicId: topic.id,
      },
      {
        content: 'Second answer',
        id: `${topic.id}-a2`,
        parentId: `${topic.id}-q2`,
        role: 'assistant',
        topicId: topic.id,
      },
      {
        content: 'Unrelated answer',
        id: `${otherTopic.id}-a1`,
        role: 'assistant',
        topicId: otherTopic.id,
      },
    ];
    await db
      .insert(messages)
      .values(
        transcript.map((item, i) => ({ ...item, createdAt: new Date(i * 1000), userId: ownerId })),
      );

    const owner = personalResourceShareRouter.createCaller({ userId: ownerId });
    const viewer = personalResourceShareRouter.createCaller({ userId: viewerId });
    const outsider = personalResourceShareRouter.createCaller({ userId: outsiderId });
    const chat = { id: topic.id, kind: 'conversation' } as const;
    const qa = { ...chat, answerId: transcript[1].id };

    await expect(viewer.getSharing(qa)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      owner.grantViewer({ ...qa, answerId: transcript[4].id, email }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(owner.grantViewer({ ...qa, accessLevel: 'edit', email })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });

    await owner.grantViewer({ ...qa, email });
    const qaShare = (await owner.getSharing(qa)).conversationShare!;
    expect(qaShare.visibility).toBe('private');
    expect(await readConversationShare(db, qaShare.shareId)).toBeUndefined();
    expect(await readConversationShare(db, qaShare.shareId, outsiderId)).toBeUndefined();
    expect(await viewer.listReceivedConversations()).toMatchObject([
      { answerId: qa.answerId, id: qaShare.shareId },
    ]);
    expect(await outsider.listReceivedConversations()).toEqual([]);

    const pair = await readConversationShare(db, qaShare.shareId, viewerId);
    expect(pair?.content).toBe('## User\n\nFirst question\n\n## Assistant\n\n**First answer**');
    expect(pair?.title).toBe('First question');
    const chatShare = (await owner.setConversationVisibility({ ...chat, visibility: 'link' }))!;
    expect(chatShare.shareId).not.toBe(qaShare.shareId);
    expect((await readConversationShare(db, chatShare.shareId))?.content).toContain(
      'Second answer',
    );

    await owner.grantViewer({ ...chat, email });
    await owner.setConversationVisibility({ ...chat, visibility: 'private' });
    expect(await readConversationShare(db, chatShare.shareId)).toBeUndefined();
    expect(await readConversationShare(db, chatShare.shareId, viewerId)).toBeDefined();
    expect((await owner.setConversationVisibility({ ...qa, visibility: 'link' }))?.shareId).toBe(
      qaShare.shareId,
    );
    expect(await readConversationShare(db, qaShare.shareId)).toEqual(pair);

    await db
      .update(messages)
      .set({ content: 'Changed answer' })
      .where(eq(messages.id, qa.answerId));
    expect(await readConversationShare(db, qaShare.shareId, viewerId)).toEqual(pair);
    await owner.setConversationVisibility({ ...qa, visibility: 'private' });
    await owner.revokeViewer({ ...qa, viewerId });
    expect(await readConversationShare(db, qaShare.shareId, viewerId)).toBeUndefined();
    expect(await viewer.listReceivedConversations()).toMatchObject([
      { answerId: null, id: chatShare.shareId },
    ]);

    await db.update(topics).set({ isDeleted: true }).where(eq(topics.id, topic.id));
    expect(await readConversationShare(db, chatShare.shareId, viewerId)).toBeUndefined();
    expect(await viewer.listReceivedConversations()).toEqual([]);
  }, 30_000);
});
