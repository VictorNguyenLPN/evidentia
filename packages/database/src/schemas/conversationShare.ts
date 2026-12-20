import { pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';

import { timestamps } from './_helpers';
import { messages } from './message';
import { topics } from './topic';

export const conversationShares = pgTable(
  'conversation_shares',
  {
    answerId: text('answer_id').references(() => messages.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title'),
    topicId: text('topic_id')
      .notNull()
      .references(() => topics.id, { onDelete: 'cascade' }),
    visibility: text('visibility').$type<'private' | 'link'>().default('private').notNull(),
    ...timestamps,
  },
  (table) => [
    unique('conversation_shares_target_unique')
      .on(table.topicId, table.answerId)
      .nullsNotDistinct(),
  ],
);
