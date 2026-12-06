// @vitest-environment node
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import { getTestDB } from '../../core/getTestDB';
import { legalDocumentChunks, legalDocuments } from '../../schemas/legalDocument';
import { LegalDocumentModel } from '../legalDocument';

const db = await getTestDB();
const id = 'shared-law-model-test';

afterEach(async () => {
  await db.delete(legalDocuments).where(eq(legalDocuments.id, id));
});

describe('shared legal read model', () => {
  it('reads only curated global documents and never returns source chunks or import metadata', async () => {
    await db.insert(legalDocuments).values({
      id,
      title: 'Shared law',
      identity: '1',
      issueDate: '2025-01-01',
      sourceUrl: 'https://vbpl.vn/example',
      sourceSha256: 'a'.repeat(64),
      body: { preamble: [], sections: [] },
      metadata: {
        privateImportPath: '/local/archive',
        legal: { sourceMetadata: { document_type: 'Luật' } },
      },
      warningCount: 1,
    });
    await db.insert(legalDocumentChunks).values({
      id: 'backend-only-test-unit',
      documentId: id,
      index: 0,
      text: 'Backend source text',
      metadata: { internal: true },
    });
    const model = new LegalDocumentModel(db);
    const item = (await model.list()).find((doc) => doc.id === id);
    expect(item).toEqual({
      id,
      title: 'Shared law',
      identity: '1',
      documentType: 'Luật',
      issueDate: '2025-01-01',
      effectDate: null,
      effectStatus: null,
    });
    const detail = await model.findById(id);
    expect(detail).toEqual({
      ...item,
      body: { preamble: [], sections: [] },
      sourceUrl: 'https://vbpl.vn/example',
      warningCount: 1,
    });
    expect(detail).not.toHaveProperty('metadata');
    expect(detail).not.toHaveProperty('chunks');
    expect(await model.findById('private-document-not-in-corpus')).toBeNull();
  });
});
