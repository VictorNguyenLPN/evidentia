import { index, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

import { fileShares } from './fileShare';
import { users } from './user';

// A signed-in viewer has to open a valid link before it can appear in their Spaces catalogue.
export const fileShareViewers = pgTable(
  'file_share_viewers',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    shareId: text('share_id')
      .notNull()
      .references(() => fileShares.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.shareId] }),
    index('file_share_viewers_share_id_idx').on(t.shareId),
  ],
);
