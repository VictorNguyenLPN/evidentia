import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import { listAdminEvents } from './audit';

describe('audit events by date', () => {
  it.each([
    {
      filters: { before: '2025-01-01T17:00:00.000Z', from: '2024-12-31T17:00:00.000Z' },
      expected: ['2024-12-31T17:00:00.000Z', '2025-01-01T17:00:00.000Z'],
    },
    {
      filters: { from: '2025-01-01', through: '2025-01-01' },
      expected: ['2025-01-01T00:00:00.000Z', '2025-01-02T00:00:00.000Z'],
    },
  ])('uses an inclusive start and an exclusive end for $filters', async ({ filters, expected }) => {
    const where = vi.fn().mockReturnValue({
      orderBy: () => ({ limit: () => ({ offset: async () => [] }) }),
    });
    const db = { select: () => ({ from: () => ({ where }) }) } as unknown as LobeChatDatabase;

    await listAdminEvents(db, { ...filters, offset: 0 });

    const query = new PgDialect().sqlToQuery(where.mock.calls[0][0]);
    expect(query.sql).toContain('"created_at" >= $1');
    expect(query.sql).toContain('"created_at" < $2');
    expect(query.params).toEqual(expected);
  });
});
