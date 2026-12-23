import type { LegalDocumentBody, LegalSection } from '@lobechat/types';
import { convert } from 'html-to-text';

const PART_RE = /^Phần\s+(?:thứ\s+\S+|[IVXLCDM]+|\d+)(?:[\s.:–—-].*)?$/iu;
const CHAPTER_RE = /^Chương\s+(?:[IVXLCDM]+|\d+[a-z]?)(?:[\s.:–—-].*)?$/iu;
const SECTION_RE = /^Mục\s+(?:[IVXLCDM]+|\d+[a-z]?)(?:[\s.:–—-].*)?$/iu;
const SUBSECTION_RE = /^Tiểu\s+mục\s+(?:[IVXLCDM]+|\d+[a-z]?)(?:[\s.:–—-].*)?$/iu;
const ARTICLE_RE = /^(Điều\s+\d+[a-z]?)(?:[\s.:–—-]+(.*))?$/iu;
const CLAUSE_EXPLICIT_RE = /^Khoản\s+\d+[a-z]?(?:[\s.:–—-].*)?$/iu;
const CLAUSE_NUMBERED_RE = /^(\d+[a-z]?)\.\s+(.+)$/u;
const POINT_EXPLICIT_RE = /^Điểm\s+[a-zđ](?:[\s.:)–—-].*)?$/iu;
const POINT_LETTERED_RE = /^([a-zđ])\)\s+(.+)$/u;

const BARE_CONTAINER_RE =
  /^(?:Phần\s+(?:thứ\s+\S+|[IVXLCDM]+|\d+)|Chương\s+(?:[IVXLCDM]+|\d+[a-z]?)|Mục\s+(?:[IVXLCDM]+|\d+[a-z]?)|Tiểu\s+mục\s+(?:[IVXLCDM]+|\d+[a-z]?))\.?$/iu;

interface StackEntry {
  level: number;
  node: LegalSection;
}

const stripControlChars = (input: string) => {
  let result = '';
  for (const char of input) {
    const code = char.codePointAt(0)!;
    const isStrippedControl =
      code <= 0x08 ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      code === 0x7f ||
      code === 0x20_0b ||
      code === 0xfe_ff;
    if (!isStrippedControl) result += char;
  }
  return result;
};

const cleanLine = (raw: string) =>
  stripControlChars(raw.normalize('NFC'))
    .replaceAll('\u00A0', ' ')
    .replaceAll(/[ \t]+/g, ' ')
    .trim();

const isUppercaseSubtitle = (line: string) => {
  if (!line || line.length > 140) return false;
  if (
    PART_RE.test(line) ||
    CHAPTER_RE.test(line) ||
    SECTION_RE.test(line) ||
    SUBSECTION_RE.test(line) ||
    ARTICLE_RE.test(line)
  )
    return false;
  const letters = line.replaceAll(/[^\p{L}]/gu, '');
  return letters.length >= 2 && letters === letters.toUpperCase();
};

const htmlToLines = (rawHtml: string): string[] => {
  const plain = convert(rawHtml, {
    selectors: [
      { format: 'skip', selector: 'script' },
      { format: 'skip', selector: 'style' },
      { format: 'skip', selector: 'iframe' },
      { format: 'skip', selector: 'object' },
      { format: 'skip', selector: 'embed' },
      { format: 'skip', selector: 'noscript' },
      { format: 'skip', selector: 'svg' },
      { format: 'skip', selector: 'button' },
      { format: 'skip', selector: 'form' },
      { format: 'skip', selector: 'input' },
      { format: 'skip', selector: 'select' },
      { format: 'skip', selector: 'textarea' },
      { format: 'skip', selector: 'img' },
      { format: 'anchor', options: { ignoreHref: true }, selector: 'a' },
      { format: 'block', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 }, selector: 'p' },
      { format: 'block', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 }, selector: 'div' },
      { format: 'block', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 }, selector: 'tr' },
      {
        format: 'heading',
        options: { leadingLineBreaks: 1, trailingLineBreaks: 1, uppercase: false },
        selector: 'h1',
      },
      {
        format: 'heading',
        options: { leadingLineBreaks: 1, trailingLineBreaks: 1, uppercase: false },
        selector: 'h2',
      },
      {
        format: 'heading',
        options: { leadingLineBreaks: 1, trailingLineBreaks: 1, uppercase: false },
        selector: 'h3',
      },
      {
        format: 'heading',
        options: { leadingLineBreaks: 1, trailingLineBreaks: 1, uppercase: false },
        selector: 'h4',
      },
      {
        format: 'heading',
        options: { leadingLineBreaks: 1, trailingLineBreaks: 1, uppercase: false },
        selector: 'h5',
      },
      {
        format: 'heading',
        options: { leadingLineBreaks: 1, trailingLineBreaks: 1, uppercase: false },
        selector: 'h6',
      },
    ],
    wordwrap: false,
  });

  return plain
    .split(/\r?\n/u)
    .map(cleanLine)
    .filter(Boolean);
};

/**
 * Parse untrusted HTML from vbpl.vn into Evidentia's structured LegalDocumentBody.
 * Strips executable/interactive markup before building Phần / Chương / Mục /
 * Tiểu mục / Điều / Khoản / Điểm hierarchy.
 */
export const parseLegalHtmlToBody = (rawHtml: string | null | undefined): LegalDocumentBody => {
  if (!rawHtml || !rawHtml.trim()) {
    return { preamble: [], sections: [] };
  }

  const lines = htmlToLines(rawHtml);
  if (!lines.length) {
    return { preamble: [], sections: [] };
  }

  const body: LegalDocumentBody = { preamble: [], sections: [] };
  const stack: StackEntry[] = [];

  const pushNode = (level: number, heading: string, paragraph?: string) => {
    while (stack.length && stack.at(-1)!.level >= level) {
      stack.pop();
    }
    const node: LegalSection = {
      children: [],
      heading,
      paragraphs: paragraph ? [paragraph] : [],
    };
    const parent = stack.at(-1);
    if (parent) {
      parent.node.children.push(node);
    } else {
      body.sections.push(node);
    }
    stack.push({ level, node });
  };

  const currentLevel = () => stack.at(-1)?.level ?? 0;
  const insideArticle = () => stack.some((entry) => entry.level === 5);

  let i = 0;
  while (i < lines.length) {
    let line = lines[i];

    const containerLevel = PART_RE.test(line)
      ? 1
      : CHAPTER_RE.test(line)
        ? 2
        : SECTION_RE.test(line)
          ? 3
          : SUBSECTION_RE.test(line)
            ? 4
            : 0;

    if (containerLevel > 0) {
      if (BARE_CONTAINER_RE.test(line) && i + 1 < lines.length && isUppercaseSubtitle(lines[i + 1])) {
        const cleanHead = line.replace(/\.+$/u, '');
        line = `${cleanHead}. ${lines[i + 1]}`;
        i += 1;
      }
      pushNode(containerLevel, line);
      i += 1;
      continue;
    }

    const articleMatch = ARTICLE_RE.exec(line);
    if (articleMatch) {
      const label = articleMatch[1].replaceAll(/\s+/g, ' ').trim();
      const rest = (articleMatch[2] ?? '').trim();
      const heading = rest ? `${label}. ${rest}` : label;
      pushNode(5, heading);
      i += 1;
      continue;
    }

    if (insideArticle()) {
      if (CLAUSE_EXPLICIT_RE.test(line)) {
        pushNode(6, line);
        i += 1;
        continue;
      }

      const numberedClause = CLAUSE_NUMBERED_RE.exec(line);
      if (numberedClause) {
        pushNode(6, `Khoản ${numberedClause[1]}`, numberedClause[2].trim());
        i += 1;
        continue;
      }

      if (POINT_EXPLICIT_RE.test(line)) {
        pushNode(7, line);
        i += 1;
        continue;
      }

      const letteredPoint = POINT_LETTERED_RE.exec(line);
      if (letteredPoint && currentLevel() >= 5) {
        pushNode(7, `Điểm ${letteredPoint[1].toLowerCase()}`, letteredPoint[2].trim());
        i += 1;
        continue;
      }
    }

    const active = stack.at(-1);
    if (active) {
      active.node.paragraphs.push(line);
    } else {
      body.preamble.push(line);
    }
    i += 1;
  }

  return body;
};
