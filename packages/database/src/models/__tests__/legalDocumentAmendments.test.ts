// @vitest-environment node
import { inArray } from 'drizzle-orm';
import { afterEach, expect, it } from 'vitest';

import { getTestDB } from '../../core/getTestDB';
import { legalDocumentChunks, legalDocuments } from '../../schemas/legalDocument';
import { legalDocumentRelations } from '../../schemas/legalDocumentRelations';
import { findLegalDocumentAmendments } from '../legalDocumentAmendments';

const db = await getTestDB();
const target = 'amendment-graph-target';
const source = 'amendment-graph-source';
const later = 'amendment-graph-later';
const provisionEvent = (eventKey: string, overrides: Record<string, string> = {}) => ({
  eventKey,
  sourcePayload: {
    eff_from: '2025-07-01',
    provision_id: 'clause-2',
    provision_title: 'Khoản 2, Điều 3',
    relation_label: 'Sửa đổi, bổ sung',
    source_doc_id: '91234',
    source_doc_title: 'Tên nguồn cũ',
    source_provision_id: 'amending-clause',
    ...overrides,
  },
});

afterEach(async () => {
  await db.delete(legalDocuments).where(inArray(legalDocuments.id, [target, source, later]));
  await db.refreshMaterializedView(legalDocumentRelations).concurrently();
});

it('backfills citable direct changes and scopes the lookup to the retrieved provisions', async () => {
  const articlePath = ['Chương I', 'Điều 3. Quy định'];
  await db.insert(legalDocuments).values(
    [target, source, later].map((id, index) => ({
      body: { preamble: [], sections: [] },
      id,
      identity: `${index + 1}/2025/QH15`,
      metadata: {
        legal: {
          provisionVersions:
            id === target
              ? [
                  provisionEvent('change'),
                  provisionEvent('no-evidence', { source_provision_id: 'pending-source' }),
                  provisionEvent('explanation', { relation_label: 'Giải thích' }),
                  provisionEvent('invalid-date', { eff_from: '2025-02-30' }),
                ]
              : id === source
                ? [
                    provisionEvent('next-hop', {
                      provision_id: 'amending-clause',
                      source_doc_id: later,
                      source_provision_id: 'later-clause',
                    }),
                  ]
                : [],
        },
      },
      sourceSha256: 'a'.repeat(64),
      sourceUrl: `https://vbpl.vn/van-ban/chi-tiet/van-ban--${91_233 + index}`,
      title: id,
      warningCount: 0,
    })),
  );
  await db.insert(legalDocumentChunks).values([
    {
      documentId: target,
      id: `${target}-affected`,
      index: 0,
      metadata: {
        legal: { hierarchyPath: [target, ...articlePath, 'Khoản 2'], provisionId: 'clause-2' },
      },
      text: 'Nội dung khoản bị sửa.',
    },
    {
      documentId: target,
      id: `${target}-child`,
      index: 1,
      metadata: {
        legal: {
          hierarchyPath: [target, ...articlePath, 'Khoản 2', 'Điểm a'],
          provisionId: 'point-a',
          versionRefs: [{ eventKey: 'change', scope: 'KHOAN', targetProvisionId: 'clause-2' }],
        },
      },
      text: 'Điểm nằm trong khoản bị sửa.',
    },
    {
      documentId: target,
      id: `${target}-sibling`,
      index: 2,
      metadata: {
        legal: { hierarchyPath: [target, ...articlePath, 'Khoản 20'], provisionId: 'clause-20' },
      },
      text: 'Khoản khác.',
    },
    {
      documentId: target,
      id: `${target}-preamble`,
      index: 3,
      metadata: { legal: { hierarchyPath: [target], nodeType: 'document' } },
      text: 'Phần mở đầu của văn bản.',
    },
    {
      documentId: source,
      id: `${source}-pending`,
      index: 0,
      metadata: { legal: { provisionId: 'pending-source' }, publicLawIndexPending: true },
      text: 'Đoạn chưa công bố.',
    },
    {
      documentId: source,
      id: `${source}-published`,
      index: 1,
      metadata: { legal: { provisionIds: ['amending-clause'] } },
      text: 'Trích đoạn sửa đổi Khoản 2.',
    },
    {
      documentId: later,
      id: `${later}-published`,
      index: 0,
      metadata: { legal: { provisionId: 'later-clause' } },
      text: 'Sửa văn bản nguồn ở bước sau.',
    },
  ]);

  await db.refreshMaterializedView(legalDocumentRelations).concurrently();
  const change = {
    chunkId: `${source}-published`,
    documentId: source,
    effectiveFrom: '2025-07-01',
    excerpt: 'Trích đoạn sửa đổi Khoản 2.',
    relationLabel: 'Sửa đổi, bổ sung',
    sourceUrl: 'https://vbpl.vn/van-ban/chi-tiet/van-ban--91234',
    targetDocumentId: target,
    targetIdentity: '1/2025/QH15',
    targetProvisionTitle: 'Khoản 2, Điều 3',
  };
  await expect(
    findLegalDocumentAmendments(db, [
      { chunkId: `${target}-child`, documentId: target },
      { chunkId: `${target}-affected`, documentId: target },
    ]),
  ).resolves.toMatchObject([change]);
  await expect(
    findLegalDocumentAmendments(db, [{ articlePath, documentId: target }]),
  ).resolves.toMatchObject([change]);
  await expect(
    findLegalDocumentAmendments(db, [{ chunkId: `${target}-sibling`, documentId: target }]),
  ).resolves.toEqual([]);
  await expect(
    findLegalDocumentAmendments(db, [{ chunkId: `${target}-preamble`, documentId: target }]),
  ).resolves.toMatchObject([change]);
  await expect(
    findLegalDocumentAmendments(db, [{ chunkId: `${source}-published`, documentId: source }]),
  ).resolves.toMatchObject([{ documentId: later, targetDocumentId: source }]);
}, 15_000);
