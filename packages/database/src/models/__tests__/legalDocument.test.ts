// @vitest-environment node
import { inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import { getTestDB } from '../../core/getTestDB';
import {
  legalDocumentChunks,
  legalDocumentEmbeddings,
  legalDocuments,
} from '../../schemas/legalDocument';
import { LegalDocumentModel } from '../legalDocument';

const db = await getTestDB();
const id = 'shared-law-model-test';
const coverageIds = ['complete', 'mixed-dimensions', 'unchunked', 'metadata'].map(
  (name) => `${id}-${name}`,
);

afterEach(async () => {
  await db.delete(legalDocuments).where(inArray(legalDocuments.id, [id, ...coverageIds]));
});

describe('shared legal read model', () => {
  it('reads only curated global documents and never returns source chunks or import metadata', async () => {
    const updatedAt = new Date('2025-01-02T00:00:00Z');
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
      updatedAt,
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
      updatedAt,
      warningCount: 1,
    });
    expect(detail).not.toHaveProperty('metadata');
    expect(detail).not.toHaveProperty('chunks');
    expect(await model.findById('private-document-not-in-corpus')).toBeNull();
  });

  it('counts complete documents once overall and once per model across configurations', async () => {
    await db.insert(legalDocuments).values(
      coverageIds.map((documentId, index) => ({
        id: documentId,
        title: documentId,
        identity: documentId,
        sourceUrl: 'https://vbpl.vn/example',
        sourceSha256: 'a'.repeat(64),
        body: { preamble: index < 3 ? ['Legal text'] : [], sections: [] },
        metadata: {},
        warningCount: 0,
      })),
    );
    const model = new LegalDocumentModel(db);
    expect(await model.getEmbeddingStats()).toEqual({
      documentCount: 0,
      eligibleDocumentCount: 3,
      metadataOnlyDocumentCount: 1,
      models: [],
      vectorCount: 0,
    });

    const units = coverageIds.slice(0, 2).flatMap((documentId) =>
      [0, 1].map((index) => ({
        id: `${documentId}-${index}`,
        documentId,
        index,
        text: 'Source text',
        metadata: {},
      })),
    );
    await db.insert(legalDocumentChunks).values(units);
    const [first, second, partialFirst, partialSecond] = units.map((unit) => unit.id);
    await db.insert(legalDocumentEmbeddings).values([
      { chunkId: first, embedding: [1, 2], model: 'dense-a', provider: 'openai' },
      { chunkId: second, embedding: [2, 1], model: 'dense-a', provider: 'openai' },
      { chunkId: partialFirst, embedding: [1, 2], model: 'dense-a', provider: 'openai' },
      { chunkId: partialSecond, embedding: [1, 2, 3], model: 'dense-a', provider: 'openai' },
      { chunkId: first, embedding: [1, 2, 3], model: 'dense-a', provider: 'local' },
      { chunkId: second, embedding: [3, 2, 1], model: 'dense-a', provider: 'local' },
      { chunkId: first, embedding: [1, 2, 3], model: 'dense-b', provider: 'local' },
      { chunkId: second, embedding: [3, 2, 1], model: 'dense-b', provider: 'local' },
    ]);

    expect(await model.getEmbeddingStats()).toEqual({
      documentCount: 1,
      eligibleDocumentCount: 3,
      metadataOnlyDocumentCount: 1,
      models: [
        { documentCount: 1, model: 'dense-a', vectorCount: 6 },
        { documentCount: 1, model: 'dense-b', vectorCount: 2 },
      ],
      vectorCount: 8,
    });
    expect((await model.getEmbeddingInventory()).configurations).toEqual([
      { dimensions: 3, documentCount: 1, model: 'dense-a', provider: 'local', vectorCount: 2 },
      { dimensions: 2, documentCount: 1, model: 'dense-a', provider: 'openai', vectorCount: 3 },
      { dimensions: 3, documentCount: 1, model: 'dense-b', provider: 'local', vectorCount: 2 },
      { dimensions: 3, documentCount: 0, model: 'dense-a', provider: 'openai', vectorCount: 1 },
    ]);
  });
});
