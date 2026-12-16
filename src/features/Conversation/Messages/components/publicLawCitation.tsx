import type { PublicLawReference, PublicLawSearch } from '@lobechat/types';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';
import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import { SKIP, visit } from 'unist-util-visit';

import { publicDocumentPath } from '@/features/ResourceLibraries/paths';

import { useConversationStore } from '../../store';
import { publicLawReferenceId } from './publicLawReference';

type Root = Extract<ReturnType<ReturnType<typeof remarkRehype>>, { type: 'root' }>;
type Element = Extract<Root['children'][number], { type: 'element' }>;
type Text = Extract<Root['children'][number], { type: 'text' }>;

export const PUBLIC_LAW_CITATION_TAG = 'public-law-citation';

const numericLabel = /^(?:\[([1-9]\d*)\]|([1-9]\d*))$/;
const inlineNumber = /(?<![\p{L}\p{N}_[])\[([1-9]\d*)\](?![\p{L}\p{N}_\]])/gu;
const citationMarkdown = remark().use(remarkGfm).use(remarkRehype);

const citationNode = (reference: PublicLawReference): Element => ({
  children: [{ type: 'text', value: `[${reference.number}]` }],
  properties: {
    documentId: reference.documentId,
    referenceNumber: reference.number,
    referenceTitle: reference.articlePath?.at(-1) ?? reference.title,
  },
  tagName: PUBLIC_LAW_CITATION_TAG,
  type: 'element',
});

export const rehypePublicLawCitations = (
  references: PublicLawReference[],
  allowBareNumbers: boolean,
) => {
  const byNumber = new Map(references.map((ref) => [ref.number, ref]));
  return (tree: Root) => {
    visit(tree, (node, index, parent) => {
      if (node.type === 'element') {
        if (node.tagName === 'a') {
          const [label] = node.children;
          if (node.children.length === 1 && label?.type === 'text') {
            const match = numericLabel.exec(label.value.trim());
            const reference = match && byNumber.get(Number(match[1] ?? match[2]));
            if (reference && node.properties.href === publicDocumentPath(reference.documentId)) {
              Object.assign(node, citationNode(reference));
            }
          }
          return SKIP;
        }
        if (['pre', 'code', 'kbd', 'samp'].includes(node.tagName)) return SKIP;
      }
      if (!allowBareNumbers || node.type !== 'text' || !parent || index === undefined) return;

      const parts: (Element | Text)[] = [];
      let end = 0;
      for (const match of node.value.matchAll(inlineNumber)) {
        const reference = byNumber.get(Number(match[1]));
        if (!reference) continue;
        if (match.index > end)
          parts.push({ type: 'text', value: node.value.slice(end, match.index) });
        parts.push(citationNode(reference));
        end = match.index + match[0].length;
      }
      if (!parts.length) return;
      if (end < node.value.length) parts.push({ type: 'text', value: node.value.slice(end) });
      parent.children.splice(index, 1, ...parts);
      return [SKIP, index + parts.length];
    });
  };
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

const styles = stylex.create({
  citation: {
    backgroundColor: { 'default': cssVar.colorFillTertiary, ':hover': cssVar.colorFillSecondary },
    borderRadius: cssVar.borderRadiusSM,
    color: cssVar.colorTextSecondary,
    display: 'inline-block',
    fontSize: '0.8em',
    fontVariantNumeric: 'tabular-nums',
    fontWeight: 600,
    lineHeight: 1.5,
    paddingInline: 4,
    textDecoration: 'none',
  },
});

interface PublicLawCitationProps {
  messageId: string;
  node?: { properties?: Element['properties'] };
}

export const PublicLawCitation = ({ messageId, node }: PublicLawCitationProps) => {
  const { t } = useTranslation('chat');
  const setScrollState = useConversationStore((s) => s.setScrollState);
  const { documentId, referenceNumber, referenceTitle } = node?.properties ?? {};
  if (typeof documentId !== 'string' || typeof referenceNumber !== 'number') return null;
  const target = publicLawReferenceId(messageId, referenceNumber);
  return (
    <a
      {...stylex.props(styles.citation)}
      href={publicDocumentPath(documentId)}
      aria-label={t('publicLawSearch.openReference', {
        number: referenceNumber,
        title: referenceTitle,
      })}
      onClick={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const item = document.getElementById(target);
        if (!(item instanceof HTMLDetailsElement)) return;
        event.preventDefault();
        setScrollState({ autoScrollDetached: true });
        item.open = true;
        item.querySelector('summary')?.focus({ preventScroll: true });
        requestAnimationFrame(() => item.scrollIntoView({ block: 'start' }));
      }}
    >
      [{referenceNumber}]
    </a>
  );
};
