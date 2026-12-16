// @vitest-environment node
import { eq, inArray } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import { getTestDB } from '../../core/getTestDB';
import {
  legalDocumentChunks,
  legalDocumentEmbeddings,
  legalDocuments,
} from '../../schemas/legalDocument';
import { LegalDocumentModel } from '../legalDocument';
import { searchLegalDocumentText } from '../legalDocumentTextSearch';

const db = await getTestDB();
const id = 'shared-law-model-test';
const coverageIds = ['complete', 'mixed-dimensions', 'unchunked', 'metadata'].map(
  (name) => `${id}-${name}`,
);

afterEach(async () => {
  await db.delete(legalDocuments).where(inArray(legalDocuments.id, [id, ...coverageIds]));
});

describe('shared legal read model', () => {
  it('finds Vietnamese phrases in readable text with stable sections and paginates each section once', async () => {
    const example = 'Quyền sử dụng đất đặc biệt';
    const paragraph = `${'Lời dẫn. '.repeat(70)}${example.normalize('NFD')} áp dụng.`;
    const section = {
      children: [{ children: [], heading: 'Khoản 1', paragraphs: [paragraph, example] }],
      heading: 'Điều 1',
      paragraphs: [],
    };
    await db.insert(legalDocuments).values([
      {
        body: {
          preamble: [example],
          sections: Array.from({ length: 15 }, () => section),
        },
        id,
        identity: '12/2025',
        issueDate: '2025-01-10',
        metadata: { internal: 'private import metadata' },
        sourceSha256: 'a'.repeat(64),
        sourceUrl: 'https://vbpl.vn/example',
        title: 'Example law',
        warningCount: 0,
      },
      {
        body: { preamble: [], sections: [] },
        id: coverageIds[0],
        identity: '13/2025',
        metadata: {},
        sourceSha256: 'b'.repeat(64),
        sourceUrl: 'https://vbpl.vn/example-2',
        title: example,
        warningCount: 0,
      },
    ]);
    const first = await searchLegalDocumentText(db, {
      page: 1,
      query: 'QUYEN   SU DUNG DAT DAC BIET',
    });
    expect(first.hasMore).toBe(true);
    expect(first.hits).toHaveLength(15);
    expect(first.hits[0]).toEqual({
      id,
      identity: '12/2025',
      issueDate: '2025-01-10',
      match: { end: example.length, start: 0 },
      path: [],
      section: null,
      snippet: example,
      title: 'Example law',
    });
    const nested = first.hits[1];
    expect(nested).toMatchObject({ path: [0, 0], section: 'Điều 1 · Khoản 1' });
    expect(nested.snippet).toMatch(/^….*Quyền sử dụng đất đặc biệt áp dụng\.$/);
    expect(nested.snippet.slice(nested.match.start, nested.match.end)).toBe(example);
    const second = await searchLegalDocumentText(db, { page: 2, query: example });
    expect(second.hasMore).toBe(false);
    expect(second.hits.map((hit) => hit.path)).toEqual([[14, 0]]);
    expect(await searchLegalDocumentText(db, { page: 1, query: '%_%' })).toEqual({
      hasMore: false,
      hits: [],
    });
    await db
      .update(legalDocuments)
      .set({ body: { preamble: [], sections: [] }, sourceSha256: 'c'.repeat(64) })
      .where(eq(legalDocuments.id, id));
    expect(await searchLegalDocumentText(db, { page: 1, query: example })).toEqual({
      hasMore: false,
      hits: [],
    });
  });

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
