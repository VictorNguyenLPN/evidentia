import { sql } from 'drizzle-orm';
import { index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { createdAt, timestamptz, updatedAt } from './_helpers';

export const adminAuditEvents = pgTable(
  'admin_audit_events',
  {
    action: text('action').notNull(),
    actorId: text('actor_id').notNull(),
    createdAt: createdAt(),
    details: jsonb('details').$type<Record<string, string | number | boolean | null>>(),
    id: uuid('id').defaultRandom().primaryKey(),
    reason: text('reason'),
    target: text('target').notNull(),
  },
  (table) => [
    index('admin_audit_events_created_at_idx').on(table.createdAt, table.id),
    index('admin_audit_events_target_idx').on(table.target, table.createdAt),
  ],
);

export type AdminOperationState =
  'queued' | 'running' | 'pausing' | 'paused' | 'failed' | 'done' | 'cancelled';
export type AdminOperationKind = 'deleteUser' | 'publicLawEmbedding';

export const adminOperations = pgTable(
  'admin_operations',
  {
    actorId: text('actor_id').notNull(),
    createdAt: createdAt(),
    dimensions: integer('dimensions'),
    embedded: integer('embedded').notNull().default(0),
    errorCode: text('error_code'),
    id: uuid('id').defaultRandom().primaryKey(),
    kind: text('kind').$type<AdminOperationKind>().notNull(),
    leaseUntil: timestamptz('lease_until'),
    model: text('model'),
    prepared: integer('prepared').notNull().default(0),
    provider: text('provider'),
    state: text('state').$type<AdminOperationState>().notNull().default('queued'),
    target: text('target').notNull(),
    total: integer('total').notNull().default(0),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('admin_operations_state_created_at_idx').on(table.state, table.createdAt),
    uniqueIndex('admin_operations_active_target_idx')
      .on(table.kind, table.target)
      .where(sql`${table.state} IN ('queued', 'running', 'pausing', 'paused', 'failed')`),
  ],
);
