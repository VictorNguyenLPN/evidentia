// @vitest-environment node
import type { SharedLegalCatalogueInput } from '@lobechat/types';
import { inArray } from 'drizzle-orm';
import { afterEach, expect, it } from 'vitest';

import { getTestDB } from '../../core/getTestDB';
import { legalDocumentChunks, legalDocuments } from '../../schemas/legalDocument';
import { LegalDocumentModel } from '../legalDocument';
import { browseLegalDocuments, legalCatalogueFacets } from '../legalDocumentCatalogue';
import { searchLegalDocumentText } from '../legalDocumentTextSearch';
import { findLegalDocumentArticleChunks } from '../legalDocumentVectorSearch';

const db = await getTestDB();
const ids = ['catalogue-primary', 'catalogue-redundant', 'catalogue-distinct'];
const input: SharedLegalCatalogueInput = {
  page: 1,
  pageSize: 1,
  q: '',
  sort: 'issued-desc',
  status: '',
  type: '',
};

const seed = async () => {
  const shared = {
    body: {
      preamble: [],
      sections: [{ children: [], heading: 'Điều 1', paragraphs: ['Nội dung cần tìm'] }],
    },
    effectStatus: 'Còn hiệu lực',
    identity: '1/2025/QH15',
    issueDate: '2025-02-02',
    metadata: { legal: { sourceMetadata: { document_type: 'Luật' } } },
    sourceSha256: 'a'.repeat(64),
    title: 'Luật Đăng ký',
    warningCount: 0,
  };
  await db.insert(legalDocuments).values([
    { ...shared, id: ids[0], sourceUrl: 'https://vbpl.vn/van-ban/chi-tiet/12345' },
    { ...shared, id: ids[1], sourceUrl: 'https://vbpl.vn/van-ban/chi-tiet/luat-dang-ky--12345' },
    {
      ...shared,
      effectStatus: null,
      id: ids[2],
      issueDate: null,
      metadata: {},
      sourceUrl: 'https://vbpl.vn/van-ban/chi-tiet/12346',
      title: 'Luật Đăng ký khác',
    },
  ]);
};

afterEach(async () => {
  await db.delete(legalDocuments).where(inArray(legalDocuments.id, ids));
});

it('pages distinct source records, matches Vietnamese without accents, and preserves old links', async () => {
  await seed();

  const first = await browseLegalDocuments(db, { ...input, q: 'LUAT DANG ky' });
  expect(first).toMatchObject({ page: 1, rows: [{ id: ids[0] }], total: 2 });
  const last = await browseLegalDocuments(db, { ...input, page: 999, q: '1/2025' });
  expect(last).toMatchObject({ page: 2, rows: [{ id: ids[2] }], total: 2 });

  const unknown = await browseLegalDocuments(db, { ...input, status: 'unknown', type: 'unknown' });
  expect(unknown.rows.map(({ id }) => id)).toEqual([ids[2]]);
  expect(await legalCatalogueFacets(db)).toEqual(
    expect.arrayContaining([
      { count: 1, documentType: 'Luật', effectStatus: 'Còn hiệu lực' },
      { count: 1, documentType: null, effectStatus: null },
    ]),
  );
  expect(await new LegalDocumentModel(db).findById(ids[1])).toMatchObject({ id: ids[1] });
});

it('finds a phrase within the reader body, with its section and without a duplicate hit', async () => {
  await seed();
  const result = await searchLegalDocumentText(db, { page: 1, query: 'noi dung can tim' });
  expect(result.hits.map(({ id, path, snippet }) => ({ id, path, snippet }))).toEqual([
    { id: ids[0], path: [0], snippet: 'Nội dung cần tìm' },
    { id: ids[2], path: [0], snippet: 'Nội dung cần tìm' },
  ]);
});

it('keeps an exact match indexed only under an alias and removes identical indexed copies', async () => {
  await seed();
  const chunk = { index: 0, metadata: { legal: { hierarchyPath: ['Điều 1'] } }, text: 'Điều 1' };
  await db.insert(legalDocumentChunks).values({ ...chunk, documentId: ids[1], id: 'alias-chunk' });
  const find = () =>
    findLegalDocumentArticleChunks(db, { article: '1', identity: '1/2025/QH15' }, 500);
  expect((await find()).map(({ documentId }) => documentId)).toEqual([ids[1]]);

  await db
    .insert(legalDocumentChunks)
    .values({ ...chunk, documentId: ids[0], id: 'primary-chunk' });
  expect((await find()).map(({ documentId }) => documentId)).toEqual([ids[0]]);
});
