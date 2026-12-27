import type { PublicLawReference } from '@lobechat/types';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';

import {
  PUBLIC_LAW_CITATION_TAG,
  rehypePublicLawCitations,
  selectCitedPublicLawSources,
} from './publicLawCitation';

const references: PublicLawReference[] = [2, 3].map((article, index) => ({
  articlePath: [`Điều ${article}`],
  documentId: 'blhs',
  excerpts: ['Public excerpt'],
  identity: '100/2015/QH13',
  number: index + 1,
  title: 'Bộ luật Hình sự',
}));

const render = async (markdown: string, allowBareNumbers = true) => {
  const pipeline = unified()
    .use(remarkParse)
    .use(remarkRehype)
    .use(rehypePublicLawCitations, references, allowBareNumbers);
  return pipeline.run(pipeline.parse(markdown));
};

describe('public legal citations in assistant Markdown', () => {
  it('maps numbered source links and adjacent bare numbers to their articles', async () => {
    const result = await render('Nguồn [1](/public-documents/blhs) [2][1].');
    const [paragraph] = result.children;
    expect(paragraph).toMatchObject({
      children: [
        { type: 'text', value: 'Nguồn ' },
        {
          properties: { referenceNumber: 1, referenceTitle: 'Điều 2, Bộ luật Hình sự' },
          tagName: PUBLIC_LAW_CITATION_TAG,
        },
        { type: 'text', value: ' ' },
        {
          properties: { referenceNumber: 2, referenceTitle: 'Điều 3, Bộ luật Hình sự' },
          tagName: PUBLIC_LAW_CITATION_TAG,
        },
        {
          properties: { referenceNumber: 1, referenceTitle: 'Điều 2, Bộ luật Hình sự' },
          tagName: PUBLIC_LAW_CITATION_TAG,
        },
        { type: 'text', value: '.' },
      ],
    });
  });

  it('preserves code, unknown numbers, and links to other documents', async () => {
    const result = await render('`[1]` § [8] [1](/public-documents/other) value[2].');
    expect(JSON.stringify(result)).not.toContain(PUBLIC_LAW_CITATION_TAG);
  });

  it('keeps ambiguous bare numbers when web citations are also present', async () => {
    const result = await render('[1] and [2](/public-documents/blhs)', false);
    expect(result.children[0]).toMatchObject({
      children: [
        { type: 'text', value: '[1] and ' },
        { properties: { referenceNumber: 2 }, tagName: PUBLIC_LAW_CITATION_TAG },
      ],
    });
  });
});

describe('References in a public legal answer', () => {
  it.each(['Điều 3 [2].', 'Điều 3 [2](/public-documents/blhs).'])(
    'keeps only the cited article and preserves its number in %s',
    (answer) => {
      const search = { references, status: 'found' as const };
      expect(selectCitedPublicLawSources(answer, search, true)).toEqual({
        references: [references[1]],
      });
    },
  );

  it('resolves only the matching attachment passage alongside web and public citations', () => {
    const attachment = {
      ...references[0],
      attachment: { endLine: 2, index: 1, startLine: 1 },
      documentId: 'private',
    };
    const search = { references: [attachment, references[1]], status: 'found' as const };
    expect(
      selectCitedPublicLawSources('[1](#attachment-1) [2](/public-documents/blhs)', search, false),
    ).toEqual({ references: search.references });
    expect(
      selectCitedPublicLawSources(
        '[1](#attachment-2) [1](/public-documents/private)',
        search,
        false,
      ),
    ).toEqual({ references: [] });
  });

  it('does not show uncited document sources as a fallback for article references', () => {
    const [source] = references;
    const search = { references, sources: [source], status: 'found' as const };
    expect(selectCitedPublicLawSources('No citation.', search, true)).toEqual({ references: [] });
  });

  it('ignores references in code, unrelated links, and bare web citations', () => {
    const search = { references, status: 'found' as const };
    expect(
      selectCitedPublicLawSources('`[1]` [2](/public-documents/other) và [1].', search, false),
    ).toEqual({ references: [] });
  });

  it('keeps legacy document sources only if the answer links to them', () => {
    const cited = { documentId: 'blhs', identity: '100/2015/QH13', title: 'Bộ luật Hình sự' };
    const unused = { documentId: 'other', identity: '2/2025', title: 'Văn bản khác' };
    expect(
      selectCitedPublicLawSources(
        '[Bộ luật Hình sự](/public-documents/blhs)',
        {
          sources: [unused, cited],
          status: 'found',
        },
        true,
      ),
    ).toEqual({ sources: [cited] });
  });
});
