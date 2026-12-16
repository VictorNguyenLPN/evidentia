import { and, desc, eq, gte, lt } from 'drizzle-orm';

import { ADMIN_PAGE_SIZE } from '@/const/admin';
import { adminAuditEvents } from '@/database/schemas';
import type { LobeChatDatabase, Transaction } from '@/database/types';

export const recordAdminEvent = (
  db: LobeChatDatabase | Transaction,
  event: typeof adminAuditEvents.$inferInsert,
) => db.insert(adminAuditEvents).values(event);

export const listAdminEvents = async (
  db: LobeChatDatabase,
  filters: {
    action?: string;
    actorId?: string;
    before?: string;
    from?: string;
    offset: number;
    target?: string;
    through?: string;
  },
) => {
  const before = filters.before
    ? new Date(filters.before)
    : filters.through
      ? new Date(new Date(filters.through).getTime() + 86_400_000)
      : undefined;
  const where = and(
    filters.action ? eq(adminAuditEvents.action, filters.action) : undefined,
    filters.actorId ? eq(adminAuditEvents.actorId, filters.actorId) : undefined,
    filters.from ? gte(adminAuditEvents.createdAt, new Date(filters.from)) : undefined,
    filters.target ? eq(adminAuditEvents.target, filters.target) : undefined,
    before ? lt(adminAuditEvents.createdAt, before) : undefined,
  );
  const rows = await db
    .select()
    .from(adminAuditEvents)
    .where(where)
    .orderBy(desc(adminAuditEvents.createdAt), desc(adminAuditEvents.id))
    .limit(ADMIN_PAGE_SIZE + 1)
    .offset(filters.offset);
  return { hasMore: rows.length > ADMIN_PAGE_SIZE, items: rows.slice(0, ADMIN_PAGE_SIZE) };
};
