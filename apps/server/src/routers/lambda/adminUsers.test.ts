// @vitest-environment node
import { getTestDB } from '@lobechat/database/test-utils';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { ADMIN_PAGE_SIZE } from '@/const/admin';
import { users } from '@/database/schemas';

import { adminRouter } from './admin';

const getServerDB = vi.hoisted(() => vi.fn());
vi.mock('@/database/core/dbAdaptor', () => ({ getServerDB }));

const listingSearch = 'evid-admin-list-';
const adminId = 'admin-users-test-admin';
const regularId = 'admin-users-test-regular';
const pagedAccounts = Array.from({ length: ADMIN_PAGE_SIZE + 1 }, (_, index) => {
  const suffix = index.toString().padStart(2, '0');
  return { email: `${listingSearch}${suffix}@example.test`, id: `${listingSearch}${suffix}` };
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

    expect(result).toEqual({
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
});
