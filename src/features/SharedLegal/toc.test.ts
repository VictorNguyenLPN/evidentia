import { describe, expect, it } from 'vitest';

import { buildLegalDocumentBody } from '@/utils/legalDocument';

import { filterLegalToc, legalToc } from './toc';

const items = legalToc(
  buildLegalDocumentBody([
    { hierarchy_path: ['Law', 'Chương I', 'Điều 1. Phạm vi', 'Khoản 1'], text: 'Text' },
    { hierarchy_path: ['Law', 'Chương I', 'Điều 2. Đối tượng'], text: 'Text' },
    { hierarchy_path: ['Law', 'Chương II', 'Điều 3. Quyền'], text: 'Text' },
  ]).sections,
);

describe('legal TOC search', () => {
  it('keeps ancestors and the original anchor when a nested heading matches', () => {
    const result = filterLegalToc(items, '  DOI TUONG  ');
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe('Chương I');
    expect(result[0].children).toEqual([items[0].children[1]]);
    expect(items[0].children).toHaveLength(2);
  });

  it('keeps all descendants when the parent matches', () => {
    expect(filterLegalToc(items, 'Chương II')).toEqual([items[1]]);
  });

  it('restores every heading for an empty search and handles no matches', () => {
    expect(filterLegalToc(items, '  ')).toBe(items);
    expect(filterLegalToc(items, 'not found')).toEqual([]);
  });
});
