import type { LegalDocumentBody, LegalSection } from '@lobechat/types';

/** Rebuild the supplied hierarchy without repeating ancestor labels or inventing missing text. */
export const buildLegalDocumentBody = (
  chunks: { hierarchy_path: string[]; text: string }[],
): LegalDocumentBody => {
  const body: LegalDocumentBody = { preamble: [], sections: [] };
  const nodes = new Map<string, LegalSection>();
  for (const chunk of chunks) {
    const headings = chunk.hierarchy_path
      .slice(1)
      .map((heading) => heading.replaceAll(/\s+/g, ' ').trim());
    let children = body.sections;
    let leaf: LegalSection | undefined;
    for (const [index, heading] of headings.entries()) {
      const key = JSON.stringify(headings.slice(0, index + 1));
      let node = nodes.get(key);
      if (!node) {
        node = { children: [], heading, paragraphs: [] };
        nodes.set(key, node);
        children.push(node);
      }
      leaf = node;
      children = node.children;
    }
    (leaf?.paragraphs ?? body.preamble).push(chunk.text);
  }
  return body;
};

/** Text documents use the same hierarchy as the reader, rather than a path on every paragraph. */
export const legalDocumentMarkdown = (body: LegalDocumentBody): string => {
  const sectionText = (section: LegalSection, depth: number): string =>
    [
      `${'#'.repeat(Math.min(depth, 6))} ${section.heading}`,
      ...section.paragraphs,
      ...section.children.map((child) => sectionText(child, depth + 1)),
    ].join('\n\n');
  return [...body.preamble, ...body.sections.map((section) => sectionText(section, 2))].join(
    '\n\n',
  );
};
