import type { PublicLawReference, PublicLawSearch } from '@lobechat/types';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import { visit } from 'unist-util-visit';

import { publicDocumentPath } from '@/features/ResourceLibraries/paths';

import { type CitationElement, renderCitationMarkup } from './answerCitationMarkup';
import { AnswerReferenceCitation } from './AnswerReference';
import { publicLawReferenceId, publicLawReferenceLabel } from './publicLawReference';

export const PUBLIC_LAW_CITATION_TAG = 'public-law-citation';

const citationMarkdown = remark().use(remarkGfm).use(remarkRehype);

const citationNode = (reference: PublicLawReference): CitationElement => ({
  children: [{ type: 'text', value: `[${reference.number}]` }],
  properties: {
    documentId: reference.documentId,
    ...(reference.attachment && { attachment: true }),
    referenceNumber: reference.number,
    referenceTitle: publicLawReferenceLabel(reference),
  },
  tagName: PUBLIC_LAW_CITATION_TAG,
  type: 'element',
});

export const rehypePublicLawCitations = (
  references: PublicLawReference[],
  allowBareNumbers: boolean,
) => {
  const byNumber = new Map(references.map((ref) => [ref.number, ref]));
  const fromBare = (number: number) => {
    const reference = byNumber.get(number);
    if (reference) return citationNode(reference);
  };
  return (tree: Parameters<typeof renderCitationMarkup>[0]) =>
    renderCitationMarkup(
      tree,
      (number, href) => {
        const reference = byNumber.get(number);
        if (!reference) return;
        const expected = reference.attachment
          ? `#attachment-${number}`
          : publicDocumentPath(reference.documentId);
        if (href === expected) return citationNode(reference);
      },
      allowBareNumbers ? fromBare : undefined,
    );
};

export const selectCitedPublicLawSources = (
  content: string,
  { references, sources }: PublicLawSearch,
  allowBareNumbers: boolean,
) => {
  if (!content || (!references?.length && !sources?.length)) return {};
  const tree = citationMarkdown.runSync(citationMarkdown.parse(content));

  if (references?.length) {
    rehypePublicLawCitations(references, allowBareNumbers)(tree);
    const cited = new Set<number>();
    visit(tree, 'element', ({ tagName, properties }) => {
      if (tagName === PUBLIC_LAW_CITATION_TAG && typeof properties.referenceNumber === 'number')
        cited.add(properties.referenceNumber);
    });
    return { references: references.filter(({ number }) => cited.has(number)) };
  }

  const links = new Set<string>();
  visit(tree, 'element', ({ tagName, properties }) => {
    if (tagName === 'a' && typeof properties.href === 'string') links.add(properties.href);
  });
  return {
    sources: sources?.filter(({ documentId }) => links.has(publicDocumentPath(documentId))),
  };
};

interface PublicLawCitationProps {
  messageId: string;
  node?: { properties?: CitationElement['properties'] };
}

export const PublicLawCitation = ({ messageId, node }: PublicLawCitationProps) => {
  const { documentId, referenceNumber, referenceTitle } = node?.properties ?? {};
  if (typeof documentId !== 'string' || typeof referenceNumber !== 'number') return null;
  return (
    <AnswerReferenceCitation
      number={referenceNumber}
      target={publicLawReferenceId(messageId, referenceNumber)}
      title={typeof referenceTitle === 'string' ? referenceTitle : undefined}
      href={
        node?.properties?.attachment
          ? `#${publicLawReferenceId(messageId, referenceNumber)}`
          : publicDocumentPath(documentId)
      }
    />
  );
};
