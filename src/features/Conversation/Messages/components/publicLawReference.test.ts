import type { PublicLawReference, SharedLegalDocument } from '@lobechat/types';
import { describe, expect, it } from 'vitest';

import {
  publicLawProcessingLabel,
  publicLawReferenceLabel,
  resolveReferenceArticle,
} from './publicLawReference';

const updatedAt = new Date('2026-01-01T00:00:00Z');
const section = { children: [], heading: 'Điều 2', paragraphs: ['Official body'] };
const document: SharedLegalDocument = {
  body: {
    preamble: [],
    sections: [
      {
        children: [{ ...section, paragraphs: ['Another provision with the same heading'] }],
        heading: 'Phụ lục',
        paragraphs: [],
      },
      { children: [section], heading: 'Chương I', paragraphs: [] },
    ],
  },
  documentType: null,
  effectDate: null,
  effectStatus: null,
  id: 'blhs',
  identity: '100/2015/QH13',
  issueDate: null,
  sourceUrl: 'https://example.com',
  title: 'Bộ luật Hình sự',
  updatedAt,
  warningCount: 0,
};
const reference: PublicLawReference = {
  articlePath: ['Chương I', 'Điều 2'],
  documentId: 'blhs',
  documentUpdatedAt: updatedAt.toISOString(),
  excerpts: ['Official'],
  identity: document.identity,
  number: 1,
  title: document.title,
};

describe('publicLawProcessingLabel', () => {
  it('pairs a short provision label with the document number', () => {
    expect(publicLawProcessingLabel(reference)).toBe('Điều 2 · 100/2015/QH13');
  });

  it('uses the title for a source without a document number', () => {
    expect(publicLawProcessingLabel({ ...reference, articlePath: undefined, identity: ' ' })).toBe(
      'Bộ luật Hình sự',
    );
  });
});

describe('publicLawReferenceLabel', () => {
  it('shortens Vietnamese provision headings while keeping their numbers and letters', () => {
    expect(
      publicLawReferenceLabel({
        ...reference,
        hierarchyPath: [
          document.title,
          'Chương I',
          'Điều 2a. Phạm vi áp dụng',
          'Khoản 10. Điều kiện',
          '  Điểm   đ) Nội dung',
        ],
      }),
    ).toBe('Điểm đ Khoản 10 Điều 2a, Bộ luật Hình sự');
  });

  it('labels legacy article references and unnumbered sections from the best available path', () => {
    expect(publicLawReferenceLabel(reference)).toBe('Điều 2, Bộ luật Hình sự');
    expect(
      publicLawReferenceLabel({ ...reference, hierarchyPath: [document.title, 'Phụ lục I'] }),
    ).toBe('Phụ lục I, Bộ luật Hình sự');
    expect(
      publicLawReferenceLabel({
        ...reference,
        articlePath: undefined,
        hierarchyPath: [document.title],
      }),
    ).toBe('Bộ luật Hình sự');
  });

  it('keeps the full document title after the clause and article', () => {
    const title = 'Luật sửa đổi, bổ sung một số điều của Bộ luật Hình sự số 12/2017/QH14';
    expect(
      publicLawReferenceLabel({
        ...reference,
        hierarchyPath: [title, 'Điều 3', 'Khoản 1'],
        identity: '12/2017/QH14',
        title,
      }),
    ).toBe(`Khoản 1 Điều 3, ${title}`);
  });
});

describe('resolveReferenceArticle', () => {
  it('uses the exact hierarchy and returns the reader anchor path', () => {
    expect(resolveReferenceArticle(document, reference)).toEqual({ path: [1, 0], section });
  });

  it('links a point to its own section within the cited article', () => {
    const point = { children: [], heading: 'Điểm c', paragraphs: ['Excerpt from point c'] };
    const clause = { children: [point], heading: 'Khoản 1', paragraphs: [] };
    const article = { ...section, children: [clause] };
    const chapter = { ...document.body.sections[1], children: [article] };

    expect(
      resolveReferenceArticle(
        { ...document, body: { ...document.body, sections: [document.body.sections[0], chapter] } },
        {
          ...reference,
          hierarchyPath: [
            document.title,
            chapter.heading,
            article.heading,
            clause.heading,
            point.heading,
          ],
        },
      ),
    ).toEqual({ path: [1, 0, 0, 0], section: point });
  });

  it('does not resolve a path from a different document revision', () => {
    expect(
      resolveReferenceArticle(
        { ...document, updatedAt: new Date('2026-02-01T00:00:00Z') },
        reference,
      ),
    ).toBeUndefined();
  });
});
