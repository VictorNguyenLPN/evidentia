// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { adminRouter } from './admin';

const db = vi.hoisted(() => ({
  $count: vi.fn(),
  execute: vi.fn(),
  query: { users: { findFirst: vi.fn() } },
}));

vi.mock('@/database/core/dbAdaptor', () => ({ getServerDB: async () => db }));

const caller = (context: Parameters<typeof adminRouter.createCaller>[0] = {}) =>
  adminRouter.createCaller(context);

beforeEach(() => {
  vi.resetAllMocks();
  db.query.users.findFirst.mockResolvedValue({ role: 'user' });
  db.$count.mockResolvedValue(12);
  db.execute.mockResolvedValue({ rows: [{ sizeBytes: 1024 }] });
});

describe('system administration status', () => {
  it('requires authentication', async () => {
    await expect(caller().status()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(db.query.users.findFirst).not.toHaveBeenCalled();
  });

  it('checks the current system role before reading counts or storage', async () => {
    const session = caller({ userId: 'viewer', workspaceId: 'workspace' });
    db.query.users.findFirst.mockResolvedValueOnce({ role: 'user,admin' });

    const status = await session.status();
    expect(status).toMatchObject({ accountCount: 12, sizeBytes: 1024 });
    expect(new Date(status.checkedAt).toISOString()).toBe(status.checkedAt);

    await expect(session.status()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(db.$count).toHaveBeenCalledOnce();
    expect(db.execute).toHaveBeenCalledOnce();
  });

  it('keeps database size unavailable when the database role cannot read it', async () => {
    db.query.users.findFirst.mockResolvedValue({ role: 'admin' });
    db.execute.mockResolvedValue({ rows: [{ sizeBytes: null }] });

    await expect(caller({ userId: 'viewer' }).status()).resolves.toMatchObject({ sizeBytes: null });
  });

  it('denies API-key access to system administration', async () => {
    db.query.users.findFirst.mockResolvedValue({ role: 'admin' });
    await expect(caller({ apiKeyScopes: null, userId: 'viewer' }).status()).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(db.$count).not.toHaveBeenCalled();
  });
});
