import { describe, expect, it } from 'vitest';

import { getTestDB } from '../../../core/getTestDB';
import { sessions, topics, users } from '../../../schemas';
import { TopicModel } from '../../topic';

const serverDB = await getTestDB();

describe('topic pin order', () => {
  const userId = 'topic-pin-user';
  const sessionId = 'topic-pin-session';
  const topicModel = new TopicModel(serverDB, userId);

  it('pages newest pins first and restores the activity order on unpin', async () => {
    await serverDB.insert(users).values({ id: userId });
    await serverDB.insert(sessions).values({ id: sessionId, userId });
    const oldActivity = new Date('2024-01-01');
    await serverDB.insert(topics).values([
      { favorite: true, id: 'legacy-pin', sessionId, updatedAt: new Date('2024-03-01'), userId },
      { id: 'older-chat', sessionId, updatedAt: oldActivity, userId },
      { id: 'newer-chat', sessionId, updatedAt: new Date('2024-02-01'), userId },
    ]);

    const [firstPin] = await topicModel.update('newer-chat', { favorite: true });
    const [lastPin] = await topicModel.update('older-chat', { favorite: true });
    await topicModel.update('newer-chat', { favorite: true });
    expect(firstPin.pinnedAt).toBeInstanceOf(Date);
    expect(lastPin.updatedAt).toEqual(oldActivity);
    const page = await topicModel.query({ containerId: sessionId, pageSize: 1 });
    expect(page.items.map((topic) => topic.id)).toEqual(['older-chat']);

    await topicModel.update('older-chat', { favorite: false });
    await topicModel.update('newer-chat', { favorite: false });
    const result = await topicModel.query({ containerId: sessionId });
    expect(result.items.map((topic) => topic.id)).toEqual([
      'legacy-pin',
      'newer-chat',
      'older-chat',
    ]);
    expect(result.items.find((topic) => topic.id === 'older-chat')?.pinnedAt).toBeNull();
  });
});
