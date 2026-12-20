// @vitest-environment node
import { inArray } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { getTestDB } from '../../../core/getTestDB';
import { messages, users, workspaces } from '../../../schemas';
import { MessageModel } from '../../message';

const db = await getTestDB();
const userId = 'law-search-test-user';
const otherUserId = 'law-search-test-other';
const workspaceId = 'law-search-test-workspace';
const search = { searchQueries: ['earlier web lookup'] };

beforeEach(async () => {
  await db.insert(users).values([{ id: userId }, { id: otherUserId }]);
  await db
    .insert(workspaces)
    .values({ id: workspaceId, name: 'Test', primaryOwnerId: userId, slug: workspaceId });
  await db.insert(messages).values([
    { id: 'law-reply', role: 'assistant', search, userId },
    { id: 'workspace-reply', role: 'assistant', userId, workspaceId },
    { id: 'other-reply', role: 'assistant', userId: otherUserId },
    { id: 'law-question', role: 'user', userId },
  ]);
});

afterEach(async () => {
  await db.delete(users).where(inArray(users.id, [userId, otherUserId]));
});

it('keeps law sources with a terminal error without replacing web sources or crossing scopes', async () => {
  const publicLaw = {
    sources: [{ documentId: 'law-1', identity: '1/2025', title: 'Law 1' }],
    status: 'found' as const,
  };
  const model = new MessageModel(db, userId);

  await expect(model.updateAssistantPublicLawSearch('other-reply', publicLaw)).resolves.toBe(false);
  await expect(model.updateAssistantPublicLawSearch('workspace-reply', publicLaw)).resolves.toBe(
    false,
  );
  await expect(model.updateAssistantPublicLawSearch('law-question', publicLaw)).resolves.toBe(
    false,
  );
  await expect(model.updateAssistantPublicLawSearch('law-reply', publicLaw)).resolves.toBe(true);
  await model.update('law-reply', { error: { type: 'ProviderContentPolicyViolation' } });

  await expect(model.findById('law-reply')).resolves.toMatchObject({
    error: { type: 'ProviderContentPolicyViolation' },
    search: { ...search, publicLaw },
  });
});
