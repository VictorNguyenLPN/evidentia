import type { PublicLawReference, SharedLegalDocument } from '@lobechat/types';
import { describe, expect, it } from 'vitest';

import { resolveReferenceArticle } from './publicLawReference';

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
  verificationStatus: null,
};

describe('resolveReferenceArticle', () => {
  it('uses the exact hierarchy and returns the reader anchor path', () => {
    expect(resolveReferenceArticle(document, reference)).toEqual({ path: [1, 0], section });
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
