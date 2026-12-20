import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, unique, uuid, varchar } from 'drizzle-orm/pg-core';

import { conversationShares } from './conversationShare';
import { documents, files } from './file';
import { users } from './user';

export const personalResourceViewers = pgTable(
  'personal_resource_viewers',
  {
    accessLevel: text('access_level').$type<'view' | 'edit'>().default('view').notNull(),
    conversationShareId: uuid('conversation_share_id').references(() => conversationShares.id, {
      onDelete: 'cascade',
    }),
    documentId: varchar('document_id', { length: 255 }).references(() => documents.id, {
      onDelete: 'cascade',
    }),
    fileId: text('file_id').references(() => files.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    viewerId: text('viewer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [
    check(
      'personal_resource_viewers_access_level_check',
      sql`${t.accessLevel} = 'view' OR (${t.accessLevel} = 'edit' AND ${t.documentId} IS NOT NULL)`,
    ),
    check(
      'personal_resource_viewers_one_resource',
      sql`num_nonnulls(${t.documentId}, ${t.fileId}, ${t.conversationShareId}) = 1`,
    ),
    unique('personal_resource_viewers_document_viewer_unique').on(
      t.documentId,
      t.viewerId,
      t.ownerId,
    ),
    unique('personal_resource_viewers_file_viewer_unique').on(t.fileId, t.viewerId, t.ownerId),
    unique('personal_resource_viewers_conversation_viewer_unique').on(
      t.conversationShareId,
      t.viewerId,
      t.ownerId,
    ),
    index('personal_resource_viewers_viewer_idx').on(t.viewerId),
    index('personal_resource_viewers_owner_idx').on(t.ownerId),
  ],
);
