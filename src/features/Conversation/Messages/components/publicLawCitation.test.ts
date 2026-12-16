import type { PublicLawReference } from '@lobechat/types';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';

import { PUBLIC_LAW_CITATION_TAG, rehypePublicLawCitations } from './publicLawCitation';

const references: PublicLawReference[] = [2, 3].map((article, index) => ({
  articlePath: [`Điều ${article}`],
  documentId: 'blhs',
  excerpts: ['Public excerpt'],
  identity: '100/2015/QH13',
  number: index + 1,
  title: 'Bộ luật Hình sự',
  verificationStatus: null,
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
          properties: { referenceNumber: 1, referenceTitle: 'Điều 2' },
          tagName: PUBLIC_LAW_CITATION_TAG,
        },
        { type: 'text', value: ' ' },
        {
          properties: { referenceNumber: 2, referenceTitle: 'Điều 3' },
          tagName: PUBLIC_LAW_CITATION_TAG,
        },
        {
          properties: { referenceNumber: 1, referenceTitle: 'Điều 2' },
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
