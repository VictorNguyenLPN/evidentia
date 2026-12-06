import { describe, expect, it } from 'vitest';

import { buildLegalDocumentBody, legalDocumentMarkdown } from './legalDocument';

describe('legal document hierarchy', () => {
  it('groups chapter/article/clause headings once and keeps source order/text', () => {
    const chunks = [
      { hierarchy_path: ['Law'], text: 'Preamble' },
      { hierarchy_path: ['Law', 'Chương I', 'Điều 1. Scope'], text: 'Article lead-in' },
      { hierarchy_path: ['Law', 'Chương  I', 'Điều 1. Scope', 'Khoản 1'], text: 'First clause' },
      { hierarchy_path: ['Law', 'Chương I', 'Điều 1. Scope', 'Khoản 2'], text: 'Second clause' },
      { hierarchy_path: ['Law', 'Chương II', 'Điều 2'], text: 'Next article' },
    ];
    const before = structuredClone(chunks);
    const body = buildLegalDocumentBody(chunks);
    expect(chunks).toEqual(before);
    expect(body.preamble).toEqual(['Preamble']);
    expect(body.sections.map((node) => node.heading)).toEqual(['Chương I', 'Chương II']);
    expect(body.sections[0].children).toHaveLength(1);
    expect(body.sections[0].children[0]).toEqual({
      children: [
        { children: [], heading: 'Khoản 1', paragraphs: ['First clause'] },
        { children: [], heading: 'Khoản 2', paragraphs: ['Second clause'] },
      ],
      heading: 'Điều 1. Scope',
      paragraphs: ['Article lead-in'],
    });
    const markdown = legalDocumentMarkdown(body);
    expect(markdown.match(/^## Chương I$/gm)).toHaveLength(1);
    expect(markdown.match(/^### Điều 1. Scope$/gm)).toHaveLength(1);
    expect(markdown).not.toContain(' > ');
    expect(markdown.indexOf('First clause')).toBeLessThan(markdown.indexOf('Second clause'));
  });

  it('keeps repeated clause numbers in separate articles and never fabricates missing ancestors', () => {
    const body = buildLegalDocumentBody([
      { hierarchy_path: ['Law', 'Điều 1', 'Khoản 1'], text: 'One' },
      { hierarchy_path: ['Law', 'Điều 2', 'Khoản 1'], text: 'Two' },
      { hierarchy_path: ['Law', 'Khoản 4a'], text: 'Unknown article' },
    ]);
    expect(body.sections.map((node) => node.heading)).toEqual(['Điều 1', 'Điều 2', 'Khoản 4a']);
    expect(body.sections[1].children[0].paragraphs).toEqual(['Two']);
  });
});
