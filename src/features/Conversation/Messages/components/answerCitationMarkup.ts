import type remarkRehype from 'remark-rehype';
import { SKIP, visit } from 'unist-util-visit';

export type CitationRoot = Extract<ReturnType<ReturnType<typeof remarkRehype>>, { type: 'root' }>;
export type CitationElement = Extract<CitationRoot['children'][number], { type: 'element' }>;
type CitationText = Extract<CitationRoot['children'][number], { type: 'text' }>;

const numericLabel = /^(?:\[([1-9]\d*)\]|([1-9]\d*))$/;
const inlineNumber = /(?<![\\\p{L}\p{N}_])\[([1-9]\d*)\](?![\p{L}\p{N}_])/gu;

const isCitation = (node: CitationRoot['children'][number] | undefined) =>
  node?.type === 'element' &&
  (node.tagName === 'public-law-citation' || node.tagName === 'web-source-citation');

const unwrapCitationGroups = (tree: CitationRoot) => {
  visit(tree, 'element', ({ children }) => {
    for (const [index, child] of children.entries()) {
      if (child.type !== 'text' || !child.value.endsWith('[') || !isCitation(children[index + 1]))
        continue;

      let last = index + 1;
      let separator = children[last + 1];
      while (
        separator?.type === 'text' &&
        /^\s*,\s*$/.test(separator.value) &&
        isCitation(children[last + 2])
      ) {
        last += 2;
        separator = children[last + 1];
      }
      if (separator?.type !== 'text' || !separator.value.startsWith(']')) continue;
      child.value = child.value.slice(0, -1);
      separator.value = separator.value.slice(1);
    }
  });
};

export const renderCitationMarkup = (
  tree: CitationRoot,
  fromLink: (number: number, href: string) => CitationElement | undefined,
  fromBareNumber?: (number: number) => CitationElement | undefined,
) => {
  visit(tree, (node, index, parent) => {
    if (node.type === 'element') {
      if (node.tagName === 'a') {
        const [label] = node.children;
        const match =
          node.children.length === 1 &&
          label?.type === 'text' &&
          numericLabel.exec(label.value.trim());
        if (match && typeof node.properties.href === 'string') {
          const citation = fromLink(Number(match[1] ?? match[2]), node.properties.href);
          if (citation) Object.assign(node, citation);
        }
        return SKIP;
      }
      if (isCitation(node) || ['pre', 'code', 'kbd', 'samp'].includes(node.tagName)) return SKIP;
    }
    if (!fromBareNumber || node.type !== 'text' || !parent || index === undefined) return;

    const parts: (CitationElement | CitationText)[] = [];
    let end = 0;
    for (const match of node.value.matchAll(inlineNumber)) {
      const citation = fromBareNumber(Number(match[1]));
      if (!citation) continue;
      if (match.index > end)
        parts.push({ type: 'text', value: node.value.slice(end, match.index) });
      parts.push(citation);
      end = match.index + match[0].length;
    }
    if (!parts.length) return;
    if (end < node.value.length) parts.push({ type: 'text', value: node.value.slice(end) });
    parent.children.splice(index, 1, ...parts);
    return [SKIP, index + parts.length];
  });
  unwrapCitationGroups(tree);
};
