import { eq, sql, type SQLWrapper } from 'drizzle-orm';

import { legalDocumentIndexState } from '../schemas/legalDocument';
import type { LobeChatDatabase } from '../types';

export const PUBLIC_LAW_INDEX_ID = 'public-laws';

export const getLegalIndexRevision = async (db: Pick<LobeChatDatabase, 'select'>) => {
  const [state] = await db
    .select({ revision: legalDocumentIndexState.revision })
    .from(legalDocumentIndexState)
    .where(eq(legalDocumentIndexState.id, PUBLIC_LAW_INDEX_ID));
  return state?.revision ?? 0;
};

export const isPendingLegalChunk = (metadata: SQLWrapper) =>
  sql`(${metadata}->>'publicLawIndexPending') IS NOT DISTINCT FROM 'true'`;

export const isPublishedLegalChunk = (metadata: SQLWrapper) =>
  sql`NOT (${isPendingLegalChunk(metadata)})`;
