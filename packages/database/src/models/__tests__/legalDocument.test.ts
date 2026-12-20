// @vitest-environment node
import { inArray, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import { getTestDB } from '../../core/getTestDB';
import {
  legalDocumentChunks,
  legalDocumentEmbeddings,
  legalDocuments,
} from '../../schemas/legalDocument';
import { LegalDocumentModel } from '../legalDocument';
import {
  findLegalDocumentArticleChunks,
  searchLegalDocumentVectors,
} from '../legalDocumentVectorSearch';

const db = await getTestDB();
const id = 'shared-law-model-test';
const coverageIds = ['complete', 'mixed-dimensions', 'unchunked', 'metadata'].map(
  (name) => `${id}-${name}`,
);

afterEach(async () => {
  await db.delete(legalDocuments).where(inArray(legalDocuments.id, [id, ...coverageIds]));
});

describe('shared legal read model', () => {
  it('returns the direct cosine top five, including duplicate and low-scoring chunks', async () => {
    const selection = { model: 'pure-cosine-test', provider: 'test' };
    await db.insert(legalDocuments).values({
      body: { preamble: [], sections: [] },
      id,
      identity: '1/2025/QH15',
      metadata: {},
      sourceSha256: 'a'.repeat(64),
      sourceUrl: 'https://example.test/law',
      title: 'Test law',
      warningCount: 0,
    });
    const rows = [
      { embedding: [1, 0, 0], key: 'first', text: 'Same text' },
      { embedding: [1, 0.1, 0], key: 'duplicate', text: 'Same text' },
      { embedding: [0.8, 0.6, 0], key: 'third', text: 'Third' },
      { embedding: [0, 1, 0], key: 'fourth', text: 'Fourth' },
      { embedding: [-0.2, 1, 0], key: 'fifth', text: 'Fifth' },
      { embedding: [-1, 0, 0], key: 'sixth', text: 'Sixth' },
      { embedding: [1, 0, 0], key: 'pending', pending: true, text: 'Pending' },
    ];
    const chunkId = (key: string) => `pure-cosine-${key}`;
    await db.insert(legalDocumentChunks).values(
      rows.map(({ key, pending, text }, index) => ({
        documentId: id,
        id: chunkId(key),
        index,
        metadata: { ...(pending && { publicLawIndexPending: true }) },
        text,
      })),
    );
    await db
      .insert(legalDocumentEmbeddings)
      .values(
        rows.map(({ embedding, key }) => ({ ...selection, chunkId: chunkId(key), embedding })),
      );

    const pure = await searchLegalDocumentVectors(db, selection, [1, 0, 0], 100, true);
    expect(pure.map((hit) => hit.chunkId)).toEqual(
      ['first', 'duplicate', 'third', 'fourth', 'fifth'].map(chunkId),
    );
    expect(pure.at(-1)?.score).toBeLessThan(0);

    const standard = await searchLegalDocumentVectors(db, selection, [1, 0, 0], 100);
    expect(standard.map((hit) => hit.chunkId)).toEqual(
      ['first', 'third', 'fourth', 'fifth', 'sixth'].map(chunkId),
    );
  }, 15_000);

  it('retrieves the requested clause and prioritizes its linked amendment', async () => {
    const otherId = coverageIds[0];
    await db.insert(legalDocuments).values(
      [id, otherId].map((documentId, index) => ({
        body: { preamble: [], sections: [] },
        id: documentId,
        identity: `${index + 1}/2025/QH15`,
        metadata:
          index === 0
            ? {
                legal: {
                  provisionVersions: [
                    {
                      eventKey: 'amendment',
                      sourcePayload: {
                        source_doc_title: 'Shared law 1',
                        source_provision_id: 'revised-provision',
                      },
                    },
                  ],
                },
              }
            : {},
        sourceSha256: 'a'.repeat(64),
        sourceUrl: 'https://vbpl.vn/example',
        title: `Shared law ${index}`,
        warningCount: 0,
      })),
    );
    await db.insert(legalDocumentChunks).values(
      [
        [id, 'Điều 173. Tội trộm cắp tài sản', 'Khoản 1. Nội dung cần tìm'],
        [id, 'Điều 173. Tội trộm cắp tài sản', 'Khoản 10. Nội dung khác'],
        [id, 'Điều 173a. Điều khác', 'Khoản 1. Nội dung khác'],
        [otherId, 'Điều 173. Điều trong luật khác', 'Khoản 1. Nội dung khác'],
        [otherId, 'Điều 174. Điều trong luật khác', 'Khoản 1. Nội dung sửa đổi'],
      ].map(([documentId, article, clause], index) => ({
        documentId,
        id: `article-lookup-${index}`,
        index,
        metadata: {
          legal: {
            hierarchyPath: ['Shared law', article, clause],
            ...(index === 0 && { versionRefs: [{ eventKey: 'amendment' }] }),
            ...(index === 3 && { provisionId: 'revised-provision' }),
            ...(index === 4 && { provisionIds: ['another-provision', 'revised-provision'] }),
          },
        },
        text: `Source text ${index}`,
      })),
    );

    const hits = await findLegalDocumentArticleChunks(
      db,
      { article: '173', clause: '1', identity: '1/2025/qh15' },
      13,
    );

    expect(hits.map(({ documentId, excerpt }) => ({ documentId, excerpt }))).toEqual([
      { documentId: otherId, excerpt: 'Source text 3' },
      { documentId: otherId, excerpt: 'Source text 4' },
      { documentId: id, excerpt: 'Source text 0' },
    ]);

    const topHit = await findLegalDocumentArticleChunks(
      db,
      { article: '173', clause: '1', identity: '1/2025/qh15' },
      13,
      1,
    );
    expect(topHit).toMatchObject([{ documentId: otherId, excerpt: 'Source text 3' }]);

    const pointLabels = ['a', 'b', 'c', 'd', 'đ', 'e', 'g'];
    await db.insert(legalDocumentChunks).values(
      pointLabels.map((point, index) => ({
        documentId: id,
        id: `point-lookup-${point}`,
        index: 50 + index,
        metadata: {
          legal: { hierarchyPath: ['Shared law', 'Điều 173', 'Khoản 1', `Điểm ${point}`] },
        },
        text: `Nội dung điểm ${point}`,
      })),
    );
    const points = await findLegalDocumentArticleChunks(
      db,
      { article: '173', clause: '1', identity: '1/2025/qh15', points: ['a', 'c'] },
      100,
    );
    expect(points.map(({ excerpt }) => excerpt)).toEqual(['Nội dung điểm a', 'Nội dung điểm c']);

    const expanded = await findLegalDocumentArticleChunks(
      db,
      { article: '173', clause: '1', identity: '1/2025/QH15', points: pointLabels },
      100,
      7,
    );
    expect(expanded.map(({ excerpt }) => excerpt)).toEqual(
      pointLabels.map((point) => `Nội dung điểm ${point}`),
    );
  }, 15_000);

  it('looks up an article by an unambiguous title and issue year', async () => {
    const editions = [
      { id, identity: '100/2015/QH13', issueDate: '2015-11-27' },
      { id: coverageIds[0], identity: '15/1999/QH10', issueDate: '1999-12-21' },
    ];
    const testLaw = { body: { preamble: [], sections: [] }, metadata: {}, warningCount: 0 };
    await db.insert(legalDocuments).values(
      editions.map((edition) => ({
        ...testLaw,
        ...edition,
        sourceSha256: edition.id,
        sourceUrl: `https://example.test/${edition.id}`,
        title: `Bộ luật Hình sự số ${edition.identity}`,
      })),
    );
    await db.insert(legalDocumentChunks).values(
      editions.map((edition) => ({
        documentId: edition.id,
        id: `${edition.id}-article`,
        index: 0,
        metadata: { legal: { hierarchyPath: ['Bộ luật Hình sự', 'Điều 120'] } },
        text: 'Article content',
      })),
    );

    const reference = { article: '120', title: 'bộ luật hình sự', year: '2015' };
    const legalDocumentModel = new LegalDocumentModel(db);
    await expect(legalDocumentModel.findByReference(reference)).resolves.toMatchObject({ id });
    await expect(
      legalDocumentModel.findByReference({ identity: '100/2015/qh13' }),
    ).resolves.toMatchObject({ id });
    await expect(findLegalDocumentArticleChunks(db, reference, 100)).resolves.toMatchObject([
      { documentId: id, identity: '100/2015/QH13' },
    ]);
    await expect(
      findLegalDocumentArticleChunks(db, { ...reference, year: '2020' }, 100),
    ).resolves.toEqual([]);

    await db.insert(legalDocuments).values({
      ...testLaw,
      id: coverageIds[1],
      identity: '200/2015/QH13',
      issueDate: '2015-12-01',
      sourceSha256: coverageIds[1],
      sourceUrl: 'https://example.test/ambiguous-law',
      title: 'Bộ luật Hình sự số 200/2015/QH13',
    });
    await expect(legalDocumentModel.findByReference(reference)).resolves.toBeUndefined();
    await expect(findLegalDocumentArticleChunks(db, reference, 100)).resolves.toEqual([]);
  });

  it('covers distinct clauses when the whole article is requested with a small limit', async () => {
    await db.insert(legalDocuments).values({
      body: { preamble: [], sections: [] },
      id,
      identity: '100/2015/QH13',
      metadata: {},
      sourceSha256: 'a'.repeat(64),
      sourceUrl: 'https://example.test/law',
      title: 'Bộ luật Hình sự',
      warningCount: 0,
    });
    await db.insert(legalDocumentChunks).values(
      ['1-a', '1-b', '1-c', '2', '3'].map((label, index) => {
        const [clause, point] = label.split('-');
        return {
          documentId: id,
          id: `clause-coverage-${label}`,
          index,
          metadata: {
            legal: {
              hierarchyPath: [
                'Bộ luật Hình sự',
                'Điều 123',
                `Khoản ${clause}. Nội dung`,
                ...(point ? [`Điểm ${point}`] : []),
              ],
            },
          },
          text: label,
        };
      }),
    );

    const reference = { article: '123', identity: '100/2015/QH13' };
    const overview = await findLegalDocumentArticleChunks(db, reference, 100, 3);
    expect(overview.map(({ excerpt }) => excerpt)).toEqual(['1-a', '2', '3']);
    const clause = await findLegalDocumentArticleChunks(db, { ...reference, clause: '1' }, 100, 2);
    expect(clause.map(({ excerpt }) => excerpt)).toEqual(['1-a', '1-b']);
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
    const configurations = (await model.getEmbeddingInventory()).configurations;
    expect(await model.getEmbeddingConfigurations()).toEqual(configurations);
    expect(configurations).toEqual([
      { dimensions: 3, documentCount: 1, model: 'dense-a', provider: 'local', vectorCount: 2 },
      { dimensions: 2, documentCount: 1, model: 'dense-a', provider: 'openai', vectorCount: 3 },
      { dimensions: 3, documentCount: 1, model: 'dense-b', provider: 'local', vectorCount: 2 },
      { dimensions: 3, documentCount: 0, model: 'dense-a', provider: 'openai', vectorCount: 1 },
    ]);
  });

  it('counts coverage for a large document within the dense retrieval budget', async () => {
    await db.transaction(async (tx) => {
      await tx.insert(legalDocuments).values({
        body: { preamble: ['Legal text. '.repeat(400_000)], sections: [] },
        id,
        identity: '1/2025/QH15',
        metadata: {},
        sourceSha256: 'a'.repeat(64),
        sourceUrl: 'https://example.test/law',
        title: 'Large test law',
        warningCount: 0,
      });
      await tx.execute(sql`
        INSERT INTO legal_document_chunks (id, document_id, index, text, metadata)
        SELECT ${id} || '-' || n, ${id}, n, 'Source text', '{}'
        FROM generate_series(1, 3000) AS n
      `);
      await tx.execute(sql`
        INSERT INTO legal_document_embeddings (chunk_id, provider, model, embedding)
        SELECT id, 'test', 'coverage-budget', '[1,2,3]'::vector
        FROM legal_document_chunks WHERE document_id = ${id}
      `);

      // Leave most of the ten-second chat budget for embedding the query and ranking the chunks.
      const startedAt = performance.now();
      const configurations = await new LegalDocumentModel(tx).getEmbeddingConfigurations();
      expect(performance.now() - startedAt).toBeLessThan(2_000);
      expect(configurations).toEqual([
        {
          dimensions: 3,
          documentCount: 1,
          model: 'coverage-budget',
          provider: 'test',
          vectorCount: 3000,
        },
      ]);
    });
  }, 15_000);
});
