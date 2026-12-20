// @vitest-environment node
import { inArray } from 'drizzle-orm';
import { afterEach, expect, it } from 'vitest';

import { getTestDB } from '../../core/getTestDB';
import {
  legalDocumentChunks,
  legalDocumentEmbeddings,
  legalDocuments,
} from '../../schemas/legalDocument';
import {
  findLegalDocumentArticleChunks,
  searchLegalDocumentVectors,
} from '../legalDocumentVectorSearch';

const db = await getTestDB();
const documents = ['evaluation-previous-edition', 'evaluation-current-edition'];
const configurations = { model: 'evaluation-vector-fixture', provider: 'evaluation' };
const title = 'Văn bản thử nghiệm về đăng ký';

afterEach(async () => {
  await db.delete(legalDocuments).where(inArray(legalDocuments.id, documents));
});

it('evaluates exact article and paraphrase retrieval against the expected edition and provision', async () => {
  for (const [index, documentId] of documents.entries()) {
    const year = 2025 + index;
    const effectStatus = index === 0 ? 'Hết hiệu lực' : 'Còn hiệu lực';
    const identity = `${index + 1}/${year}/QH15`;
    const chunkId = `${documentId}-article`;
    const excerpt = index === 0 ? 'Nội dung lịch sử.' : 'Hồ sơ đăng ký cần có mẫu xác nhận.';
    await db.insert(legalDocuments).values({
      body: {
        preamble: [],
        sections: [{ children: [], heading: 'Điều 1', paragraphs: [excerpt] }],
      },
      effectStatus,
      id: documentId,
      identity,
      issueDate: `${year}-01-01`,
      metadata: {},
      sourceSha256: String(index).repeat(64),
      sourceUrl: `https://example.invalid/${year}`,
      title,
      warningCount: 0,
    });
    await db.insert(legalDocumentChunks).values({
      documentId,
      id: chunkId,
      index: 0,
      metadata: { legal: { hierarchyPath: [title, 'Điều 1'] } },
      text: excerpt,
    });
    await db.insert(legalDocumentEmbeddings).values({
      ...configurations,
      chunkId,
      embedding: index === 0 ? [0.2, 1] : [1, 0.1],
    });
    await expect(
      findLegalDocumentArticleChunks(db, { article: '1', identity }, 500),
    ).resolves.toMatchObject([
      { documentId, effectStatus, excerpt, hierarchyPath: [title, 'Điều 1'] },
    ]);
  }

  // Fixed embedding for the fixture paraphrase so provider availability cannot affect the evaluation.
  await expect(
    searchLegalDocumentVectors(db, configurations, [1, 0], 500, true, 1),
  ).resolves.toMatchObject([
    { documentId: documents[1], effectStatus: 'Còn hiệu lực', hierarchyPath: [title, 'Điều 1'] },
  ]);
  await expect(
    findLegalDocumentArticleChunks(db, { article: '99', identity: '2/2026/QH15' }, 500),
  ).resolves.toEqual([]);
}, 30_000);
