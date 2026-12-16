// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ADMIN_PAGE_SIZE } from '@/const/admin';
import { PERSONAL_CHAT_ROUTE_PREFIX } from '@/const/personalChatApi';
import { AgentTransferJobModel } from '@/database/models/agentTransferJob';
import {
  adminOperations,
  files,
  messages,
  session,
  topics,
  users,
  workspaces,
} from '@/database/schemas';
import { runNextAdminOperation } from '@/server/services/admin/operations';

import { adminRouter } from './admin';

const getServerDB = vi.hoisted(() => vi.fn());
const deleteUserSessions = vi.hoisted(() => vi.fn());
vi.mock('@/database/core/dbAdaptor', () => ({ getServerDB }));
vi.mock('@/auth', () => ({
  auth: { $context: Promise.resolve({ internalAdapter: { deleteUserSessions } }) },
}));

const listingSearch = 'evid-admin-list-';
const adminId = 'admin-users-test-admin';
const regularId = 'admin-users-test-regular';
const pagedAccounts = Array.from({ length: ADMIN_PAGE_SIZE + 1 }, (_, index) => {
  const suffix = index.toString().padStart(2, '0');
  return { email: `${listingSearch}${suffix}@example.test`, id: `${listingSearch}${suffix}` };
});

describe('Administration user deletion', () => {
  it('requires a system admin session and prevents self-deletion', async () => {
    const input = { reason: 'Test account cleanup', userId: regularId };
    await expect(adminRouter.createCaller({}).deleteUser(input)).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    await expect(
      adminRouter.createCaller({ userId: regularId }).deleteUser(input),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      adminRouter.createCaller({ apiKeyScopes: [], userId: adminId }).deleteUser(input),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      adminRouter.createCaller({ userId: adminId }).deleteUser({ ...input, userId: adminId }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(deleteUserSessions).not.toHaveBeenCalled();
  });

  it('preserves the account if an agent transfer blocks deletion', async () => {
    const spy = vi
      .spyOn(AgentTransferJobModel, 'hasPendingJobTouchingUser')
      .mockResolvedValueOnce(true);
    try {
      await expect(
        adminRouter
          .createCaller({ userId: adminId })
          .deleteUser({ reason: 'Test account cleanup', userId: regularId }),
      ).rejects.toMatchObject({
        code: 'CONFLICT',
      });
      expect(await db.$count(users, eq(users.id, regularId))).toBe(1);
      expect(deleteUserSessions).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('permanently deletes the account, its data and sessions, and can be retried', async () => {
    const userId = 'admin-users-test-delete-target';
    const visitorTopicId = 'admin-users-deleted-visitor-topic';
    await db.insert(users).values({ email: 'evid-delete-target@example.test', id: userId });
    try {
      await db.insert(messages).values({ role: 'user', userId });
      await db
        .insert(session)
        .values({ expiresAt: new Date(Date.now() + 60_000), id: userId, token: userId, userId });
      await db.insert(topics).values({ id: visitorTopicId, senderId: userId, userId: regularId });
      const caller = adminRouter.createCaller({ userId: adminId });
      const job = await caller.deleteUser({ reason: 'Test account cleanup', userId });
      await expect(caller.operations({ offset: 0 })).resolves.toMatchObject({
        items: [{ id: job.id, state: 'queued' }],
      });
      await runNextAdminOperation(db);
      expect(await db.$count(users, eq(users.id, userId))).toBe(0);
      expect(await db.$count(messages, eq(messages.userId, userId))).toBe(0);
      expect(await db.$count(session, eq(session.userId, userId))).toBe(0);
      expect(await db.$count(topics, eq(topics.id, visitorTopicId))).toBe(0);
      expect(await db.$count(users, eq(users.id, regularId))).toBe(1);
      expect(deleteUserSessions).toHaveBeenCalledWith(userId);
      await expect(caller.operations({ offset: 0 })).resolves.toMatchObject({
        items: [{ id: job.id, state: 'done' }],
      });
      await expect(caller.auditEvents({ offset: 0, target: userId })).resolves.toMatchObject({
        items: [{ action: 'operation.done' }, { action: 'user.delete.queued' }],
      });
    } finally {
      await db.delete(adminOperations).where(eq(adminOperations.target, userId));
      await db.delete(topics).where(eq(topics.id, visitorTopicId));
      await db.delete(users).where(eq(users.id, userId));
    }
  });
});
describe('Admin account safeguards', () => {
  it('protects the current administrator and blocks deletion before workspace transfer', async () => {
    const caller = adminRouter.createCaller({ userId: adminId });
    await expect(
      caller.updateUser({ action: 'user', reason: 'Role change', userId: adminId }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const [workspace] = await db
      .insert(workspaces)
      .values({
        name: 'Admin deletion fixture',
        primaryOwnerId: regularId,
        slug: 'admin-delete-fixture',
      })
      .returning({ id: workspaces.id });
    try {
      await expect(
        caller.deleteUser({ reason: 'Request deletion', userId: regularId }),
      ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
      await expect(caller.userDetails({ userId: regularId })).resolves.toMatchObject({
        ownedWorkspaces: 1,
      });
    } finally {
      await db.delete(workspaces).where(eq(workspaces.id, workspace.id));
    }
  });
});

const accounts = [
  { fullName: 'EVID_lookup%42', id: adminId, role: 'admin' },
  { email: 'evid_lookup%42@example.test', id: regularId },
  { email: 'evidXlookupZ42@example.test', id: 'admin-users-test-decoy' },
  ...pagedAccounts,
];
let db: Awaited<ReturnType<typeof getTestDB>>;

beforeAll(async () => {
  db = await getTestDB();
  getServerDB.mockResolvedValue(db);
  await db.insert(users).values(accounts);
});

afterAll(async () => {
  await db?.delete(users).where(
    inArray(
      users.id,
      accounts.map(({ id }) => id),
    ),
  );
});

describe('Administration user search', () => {
  it('finds a literal, case-insensitive match in either name or email', async () => {
    const result = await adminRouter.createCaller({ userId: adminId }).users({
      offset: 0,
      search: '  EVID_lookup%42 ',
    });

    expect(result).toMatchObject({
      total: 2,
      users: [
        { email: 'evid_lookup%42@example.test', id: regularId, name: null, role: 'user' },
        { email: null, id: adminId, name: 'EVID_lookup%42', role: 'admin' },
      ],
    });
  });

  it('counts all matching users and applies the page offset to that result', async () => {
    const caller = adminRouter.createCaller({ userId: adminId });
    const first = await caller.users({ offset: 0, search: listingSearch });
    const next = await caller.users({ offset: ADMIN_PAGE_SIZE, search: listingSearch });

    expect(first.total).toBe(ADMIN_PAGE_SIZE + 1);
    expect(first.users).toHaveLength(ADMIN_PAGE_SIZE);
    expect(next.total).toBe(first.total);
    expect(next.users.map(({ email }) => email)).toEqual([pagedAccounts.at(-1)?.email]);
  });

  it('returns live file and message counts and recorded token usage for each account', async () => {
    const file = { fileType: 'text/plain', name: 'fixture.txt', size: 1, url: 'fixtures/text' };
    await db.insert(files).values([
      { ...file, userId: regularId },
      { ...file, isDeleted: false, userId: regularId },
      { ...file, isDeleted: true, userId: regularId },
      { ...file, userId: pagedAccounts[0].id },
    ]);
    const trashedTopic = 'admin-users-trashed-topic';
    const visitorTopic = 'admin-users-visitor-topic';
    await db.insert(topics).values([
      { id: trashedTopic, isDeleted: true, userId: regularId },
      { id: visitorTopic, senderId: 'test-visitor', userId: regularId },
    ]);
    const assistant = { role: 'assistant', userId: regularId };
    await db.insert(messages).values([
      { ...assistant, metadata: { usage: { totalTokens: 300 } }, usage: { totalTokens: 120 } },
      { ...assistant, metadata: { usage: { totalTokens: 80 } } },
      { ...assistant, usage: { totalInputTokens: 40, totalOutputTokens: 60 } },
      { ...assistant, metadata: { totalInputTokens: 10, totalOutputTokens: 20 } },
      { ...assistant, role: 'user', usage: { totalTokens: 300 } },
      { ...assistant, metadata: { copied: true }, usage: { totalTokens: 300 } },
      { ...assistant, isDeleted: true, usage: { totalTokens: 300 } },
      { ...assistant, topicId: trashedTopic, usage: { totalTokens: 300 } },
      { ...assistant, topicId: visitorTopic, usage: { totalTokens: 300 } },
      { ...assistant, usage: { totalTokens: 1000 }, userId: pagedAccounts.at(-1)!.id },
    ]);

    const caller = adminRouter.createCaller({ userId: adminId });
    const matching = await caller.users({ offset: 0, search: 'evid_lookup%42' });
    expect(matching.users).toMatchObject([
      { fileCount: 2, id: regularId, messageCount: 6, tokenCount: 330 },
      { fileCount: 0, id: adminId, messageCount: 0, tokenCount: 0 },
    ]);
    const next = await caller.users({ offset: ADMIN_PAGE_SIZE, search: listingSearch });
    expect(next.users).toMatchObject([{ fileCount: 0, messageCount: 1, tokenCount: 1000 }]);
  });

  it('returns no account data without the system admin role', async () => {
    const input = { offset: 0, search: listingSearch };
    await expect(adminRouter.createCaller({}).users(input)).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
    });
    await expect(
      adminRouter.createCaller({ userId: regularId }).users(input),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('groups only recorded chat usage in the selected period by API source', async () => {
    await db.insert(messages).values([
      {
        provider: `${PERSONAL_CHAT_ROUTE_PREFIX}fixture`,
        role: 'assistant',
        usage: { cost: 0.03, totalTokens: 11 },
        userId: regularId,
      },
      {
        provider: `${PERSONAL_CHAT_ROUTE_PREFIX}fixture`,
        role: 'assistant',
        usage: { cost: 9, totalTokens: 500 },
        userId: regularId,
        createdAt: new Date(Date.now() - 8 * 86_400_000),
      },
    ]);
    const result = await adminRouter.createCaller({ userId: adminId }).usage({ days: 7 });
    expect(result.groups.find(({ scope }) => scope === 'personal')).toMatchObject({
      cost: 0.03,
      messageCount: 1,
      tokenCount: 11,
    });
  });
});
