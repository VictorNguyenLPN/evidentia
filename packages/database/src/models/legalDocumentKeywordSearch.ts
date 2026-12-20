import { and, eq, inArray, sql } from 'drizzle-orm';

import { legalDocumentChunks, legalDocuments } from '../schemas/legalDocument';
import type { LobeChatDatabase } from '../types';
import { isPublishedLegalChunk } from './legalDocumentIndex';
import type { LegalDocumentSearchHit } from './legalDocumentVectorSearch';

const hierarchyPath = sql<unknown>`${legalDocumentChunks.metadata} #> '{legal,hierarchyPath}'`;

export const readLegalKeywordCorpus = (db: Pick<LobeChatDatabase, 'select'>) =>
  db
    .select({
      hierarchyPath,
      id: legalDocumentChunks.id,
      text: legalDocumentChunks.text,
      title: legalDocuments.title,
    })
    .from(legalDocumentChunks)
    .innerJoin(legalDocuments, eq(legalDocumentChunks.documentId, legalDocuments.id))
    .where(isPublishedLegalChunk(legalDocumentChunks.metadata));

export const readLegalKeywordHits = async (
  db: LobeChatDatabase,
  ranking: { id: string; score: number }[],
  excerptLength: number,
): Promise<LegalDocumentSearchHit[]> => {
  if (!ranking.length) return [];
  const hits = await db
    .select({
      chunkId: legalDocumentChunks.id,
      documentId: legalDocuments.id,
      documentUpdatedAt: legalDocuments.updatedAt,
      effectDate: legalDocuments.effectDate,
      effectStatus: legalDocuments.effectStatus,
      excerpt: sql<string>`left(${legalDocumentChunks.text}, ${excerptLength})`,
      hierarchyPath,
      identity: legalDocuments.identity,
      title: legalDocuments.title,
    })
    .from(legalDocumentChunks)
    .innerJoin(legalDocuments, eq(legalDocumentChunks.documentId, legalDocuments.id))
    .where(
      and(
        inArray(
          legalDocumentChunks.id,
          ranking.map(({ id }) => id),
        ),
        isPublishedLegalChunk(legalDocumentChunks.metadata),
      ),
    );
  const byId = new Map(hits.map((hit) => [hit.chunkId, hit]));
  return ranking.flatMap(({ id, score }) => {
    const hit = byId.get(id);
    return hit ? [{ ...hit, score }] : [];
  });
};
