import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';

import type { LegalDocumentBody, LegalSection } from '@/types/legalDocument';

import { LEGAL_PREAMBLE_ID, legalSectionId } from './toc';

const styles = stylex.create({
  text: {
    color: cssVar.colorText,
    fontSize: 16,
    lineHeight: 1.75,
    overflowWrap: 'anywhere',
  },
  chapter: { fontSize: 18, fontWeight: 600, marginBlock: 28, textAlign: 'center' },
  article: { fontSize: 17, fontWeight: 600, marginBlockStart: 24, marginBlockEnd: 12 },
  paragraph: { marginBlock: 8, whiteSpace: 'pre-wrap' },
  anchor: {
    scrollMarginBlockStart: 16,
    backgroundColor: { 'default': 'transparent', ':target': cssVar.colorFillTertiary },
  },
});

const Section = ({
  section,
  path,
  showAnchors,
}: {
  path: number[];
  section: LegalSection;
  showAnchors: boolean;
}) => {
  const clause = /^(Khoản|Điểm)\s+(.+)$/u.exec(section.heading);
  const chapter = /^(Chương|Phần|Mục|Tiểu mục)\b/iu.test(section.heading);
  // Number clauses/points as a legal text, retaining any lead-in carried by the source heading.
  const heading = clause
    ? clause[2]
        .replace(/^([\d\p{L}]+)(?:\.\s*|\s*$)/u, `$1${clause[1] === 'Điểm' ? ')' : '.'} `)
        .trim()
    : section.heading;
  const marker = clause?.[2].match(/^([\d\p{L}]+)/u)?.[1];
  const alreadyNumbered =
    marker && new RegExp(`^\\s*${marker}[.)](?:\\s|$)`, 'u').test(section.paragraphs[0] ?? '');
  return (
    <section id={showAnchors ? legalSectionId(path) : undefined} {...stylex.props(styles.anchor)}>
      {chapter ? (
        <h2 {...stylex.props(styles.chapter)}>{heading}</h2>
      ) : (
        !clause && <h3 {...stylex.props(styles.article)}>{heading}</h3>
      )}
      {clause && (
        <p {...stylex.props(styles.paragraph)}>
          {!alreadyNumbered && <strong>{heading} </strong>}
          {section.paragraphs[0]}
        </p>
      )}
      {(clause ? section.paragraphs.slice(1) : section.paragraphs).map((text, index) => (
        <p {...stylex.props(styles.paragraph)} key={index}>
          {text}
        </p>
      ))}
      {section.children.map((child, index) => (
        <Section
          key={child.heading}
          path={[...path, index]}
          section={child}
          showAnchors={showAnchors}
        />
      ))}
    </section>
  );
};

export const LegalText = ({
  body,
  showAnchors = true,
}: {
  body: LegalDocumentBody;
  showAnchors?: boolean;
}) => (
  <div {...stylex.props(styles.text)}>
    {!!body.preamble.length && (
      <div id={showAnchors ? LEGAL_PREAMBLE_ID : undefined} {...stylex.props(styles.anchor)}>
        {body.preamble.map((text, index) => (
          <p {...stylex.props(styles.paragraph)} key={index}>
            {text}
          </p>
        ))}
      </div>
    )}
    {body.sections.map((section, index) => (
      <Section key={section.heading} path={[index]} section={section} showAnchors={showAnchors} />
    ))}
  </div>
);
