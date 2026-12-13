import { index, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';

import { documentShares } from './documentShare';
import { users } from './user';

export const documentShareViewers = pgTable(
  'document_share_viewers',
  {
    shareId: uuid('share_id')
      .notNull()
      .references(() => documentShares.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.shareId] }),
    index('document_share_viewers_share_id_idx').on(t.shareId),
  ],
);
