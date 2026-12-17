// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import { generateEntityId } from '@lobechat/utils';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { agents, messages, topics, users } from '@/database/schemas';

import { persistChatTurn } from './persistChatTurn';

const db = await getTestDB();

const withAgent = async (run: (userId: string, agentId: string) => Promise<void>) => {
  const userId = crypto.randomUUID();
  await db.insert(users).values({ id: userId });
  try {
    const [agent] = await db.insert(agents).values({ userId }).returning({ id: agents.id });
    await run(userId, agent.id);
  } finally {
    await db.delete(users).where(eq(users.id, userId));
  }
};

const turn = (agentId: string) => ({
  agentId,
  newAssistantMessage: { id: generateEntityId('messages') },
  newTopic: { id: generateEntityId('topics'), title: 'First turn' },
  newUserMessage: { content: 'Question', id: generateEntityId('messages') },
});

describe('first chat turn', () => {
  it('rolls back the topic when the message pair cannot be inserted', () =>
    withAgent(async (userId, agentId) => {
      const input = turn(agentId);
      input.newAssistantMessage.id = input.newUserMessage.id;

      await expect(persistChatTurn(db, userId, undefined, input)).rejects.toMatchObject({
        code: 'CONFLICT',
      });
      expect(
        await db.query.topics.findFirst({ where: eq(topics.id, input.newTopic.id) }),
      ).toBeUndefined();
      expect(
        await db.query.messages.findFirst({ where: eq(messages.id, input.newUserMessage.id) }),
      ).toBeUndefined();
    }));

  it('replays the committed pair after a response is lost only for the same owner and request', () =>
    withAgent(async (userId, agentId) => {
      const input = turn(agentId);
      const persisted = await persistChatTurn(db, userId, undefined, input);
      const recovered = await persistChatTurn(db, userId, undefined, input);

      expect(recovered).toMatchObject({
        assistantMessage: { id: persisted.assistantMessage.id },
        replayed: true,
        topicId: persisted.topicId,
        userMessage: { id: persisted.userMessage.id },
      });
      expect(
        await db.query.messages.findMany({ where: eq(messages.topicId, persisted.topicId) }),
      ).toHaveLength(2);
      await expect(
        persistChatTurn(db, userId, undefined, {
          ...input,
          newUserMessage: { ...input.newUserMessage, content: 'Different question' },
        }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
      await withAgent(async (otherId, otherAgentId) => {
        await expect(
          persistChatTurn(db, otherId, undefined, { ...input, agentId: otherAgentId }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
      });
    }));
});
