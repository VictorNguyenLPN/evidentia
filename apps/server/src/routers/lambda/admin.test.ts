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
  db.execute
    .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
    .mockResolvedValueOnce({ rows: [{ ready: true }, { ready: false }] });
});

describe('system administration status', () => {
  it('requires authentication', async () => {
    await expect(caller().status()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(db.query.users.findFirst).not.toHaveBeenCalled();
  });

  it('checks the current system role before reading overview data', async () => {
    const session = caller({ userId: 'viewer', workspaceId: 'workspace' });
    db.query.users.findFirst.mockResolvedValueOnce({ role: 'user,admin' });

    const status = await session.status();
    expect(status).toMatchObject({
      accountCount: 12,
      databaseReachable: true,
      vectorIndexesNeedingAttention: 1,
    });
    expect(new Date(status.checkedAt).toISOString()).toBe(status.checkedAt);

    await expect(session.status()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(db.$count).toHaveBeenCalledOnce();
    expect(db.execute).toHaveBeenCalledTimes(2);
  });

  it('keeps the database check visible when counts or index inventory cannot be read', async () => {
    db.query.users.findFirst.mockResolvedValue({ role: 'admin' });
    db.$count.mockRejectedValue(new Error('Count failed'));
    db.execute.mockReset();
    db.execute
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockRejectedValueOnce(new Error('Index check failed'));

    await expect(caller({ userId: 'viewer' }).status()).resolves.toMatchObject({
      accountCount: null,
      databaseReachable: true,
      vectorIndexesNeedingAttention: null,
    });
  });

  it('reports a failed database probe without substituting a successful one', async () => {
    db.query.users.findFirst.mockResolvedValue({ role: 'admin' });
    db.execute.mockReset();
    db.execute.mockRejectedValueOnce(new Error('Probe failed')).mockResolvedValueOnce({ rows: [] });

    await expect(caller({ userId: 'viewer' }).status()).resolves.toMatchObject({
      accountCount: 12,
      databaseReachable: false,
      vectorIndexesNeedingAttention: 0,
    });
  });

  it('denies API-key access to system administration', async () => {
    db.query.users.findFirst.mockResolvedValue({ role: 'admin' });
    await expect(caller({ apiKeyScopes: null, userId: 'viewer' }).status()).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(db.$count).not.toHaveBeenCalled();
  });

  it('denies an administrator authenticated by the main app session', async () => {
    db.query.users.findFirst.mockResolvedValue({ role: 'admin' });
    await expect(caller({ adminSession: false, userId: 'viewer' }).status()).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(db.query.users.findFirst).not.toHaveBeenCalled();
  });
});

it('prevents a non-admin from reading or changing system model recommendations', async () => {
  const session = caller({ userId: 'member' });
  await expect(session.serviceModelRecommendations()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(
    session.setServiceModelRecommendation({
      role: 'llm',
      selection: { model: 'some-model', provider: 'google' },
    }),
  ).rejects.toMatchObject({ code: 'FORBIDDEN' });
});
