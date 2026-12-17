import { sql, type SQLWrapper } from 'drizzle-orm';

export const isPendingLegalChunk = (metadata: SQLWrapper) =>
  sql`(${metadata}->>'publicLawIndexPending') IS NOT DISTINCT FROM 'true'`;

export const isPublishedLegalChunk = (metadata: SQLWrapper) =>
  sql`NOT (${isPendingLegalChunk(metadata)})`;
