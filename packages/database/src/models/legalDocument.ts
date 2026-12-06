import { asc, eq, sql } from 'drizzle-orm';

import { legalDocuments } from '../schemas/legalDocument';
import type { LobeChatDatabase } from '../types';

const summaryFields = {
  documentType: sql<
    string | null
  >`${legalDocuments.metadata}->'legal'->'sourceMetadata'->>'document_type'`,
  effectDate: legalDocuments.effectDate,
  effectStatus: legalDocuments.effectStatus,
  id: legalDocuments.id,
  identity: legalDocuments.identity,
  issueDate: legalDocuments.issueDate,
  title: legalDocuments.title,
};

/** Global, curated read model. No user/private resource is joined or exposed here. */
export class LegalDocumentModel {
  constructor(private readonly db: LobeChatDatabase) {}

  // shortcut: this corpus has 306 documents; add cursor pagination before exceeding 500.
  list = () =>
    this.db
      .select(summaryFields)
      .from(legalDocuments)
      .orderBy(asc(legalDocuments.title))
      .limit(500);

  findById = async (id: string) => {
    const [document] = await this.db
      .select({
        ...summaryFields,
        body: legalDocuments.body,
        sourceUrl: legalDocuments.sourceUrl,
        warningCount: legalDocuments.warningCount,
      })
      .from(legalDocuments)
      .where(eq(legalDocuments.id, id));
    return document ?? null;
  };
}
