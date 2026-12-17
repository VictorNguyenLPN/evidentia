import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';

import { densityTokens } from '@/styles/density.stylex';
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
  referenceText: { color: 'inherit', fontSize: 'inherit', lineHeight: 'inherit' },
  referenceHeading: { fontSize: 'inherit' },
  referenceMarker: { fontWeight: 400 },
  referenceParagraph: {
    marginBlockStart: 0,
    marginBlockEnd: `calc(${densityTokens['--lobe-density-content-gap']} / 2)`,
  },
  paragraph: { marginBlock: 8, whiteSpace: 'pre-wrap', fontWeight: 400 },
  anchor: {
    scrollMarginBlockStart: 16,
    backgroundColor: { 'default': 'transparent', ':target': cssVar.colorFillTertiary },
  },
});

type LegalTextVariant = 'document' | 'reference';

const normalizeClauseText = (text: string) =>
  text.normalize('NFC').replaceAll(/\s+/g, ' ').trim().toLocaleLowerCase('vi');

const getClausePrefix = (kind: string, label: string, paragraph = '') => {
  const marker = label.match(/^[\d\p{L}]+/u)?.[0];
  const separator = kind === 'Điểm' ? ')' : '.';

  if (marker) {
    if (new RegExp(`^\\s*${marker}[.)](?:\\s|$)`, 'u').test(paragraph)) return;

    // Keep the source paragraph when it already starts with the heading's lead-in.
    const leadIn = normalizeClauseText(label.slice(marker.length).replace(/^[.)]/u, '')).replace(
      /[\p{P}\s]+$/u,
      '',
    );
    if (leadIn) {
      const opening = normalizeClauseText(paragraph);
      if (opening.startsWith(leadIn) && /^(?:[\s\p{P}]|$)/u.test(opening.slice(leadIn.length))) {
        return `${marker}${separator}`;
      }
    }
  }

  return label.replace(/^([\d\p{L}]+)(?:\.\s*|\s*$)/u, `$1${separator} `).trim();
};

const Section = ({
  section,
  path,
  showAnchors,
  variant,
}: {
  path: number[];
  section: LegalSection;
  showAnchors: boolean;
  variant: LegalTextVariant;
}) => {
  const clause = /^(Khoản|Điểm)\s+(.+)$/u.exec(section.heading);
  const chapter = /^(Chương|Phần|Mục|Tiểu mục)\b/iu.test(section.heading);
  const prefix = clause ? getClausePrefix(clause[1], clause[2], section.paragraphs[0]) : undefined;
  const showHeading = !clause && (variant === 'document' || path.length > 1);
  const headingStyle = stylex.props(
    chapter ? styles.chapter : styles.article,
    variant === 'reference' && [styles.referenceHeading, styles.referenceParagraph],
  );
  const paragraphStyle = stylex.props(
    styles.paragraph,
    variant === 'reference' && styles.referenceParagraph,
  );
  return (
    <section id={showAnchors ? legalSectionId(path) : undefined} {...stylex.props(styles.anchor)}>
      {showHeading &&
        (chapter ? (
          <h2 {...headingStyle}>{section.heading}</h2>
        ) : (
          <h3 {...headingStyle}>{section.heading}</h3>
        ))}
      {clause && (
        <p {...paragraphStyle}>
          {prefix && (
            <strong {...stylex.props(variant === 'reference' && styles.referenceMarker)}>
              {prefix}{' '}
            </strong>
          )}
          {section.paragraphs[0]}
        </p>
      )}
      {(clause ? section.paragraphs.slice(1) : section.paragraphs).map((text, index) => (
        <p {...paragraphStyle} key={index}>
          {text}
        </p>
      ))}
      {section.children.map((child, index) => (
        <Section
          key={child.heading}
          path={[...path, index]}
          section={child}
          showAnchors={showAnchors}
          variant={variant}
        />
      ))}
    </section>
  );
};

export const LegalText = ({
  body,
  showAnchors = true,
  variant = 'document',
}: {
  body: LegalDocumentBody;
  showAnchors?: boolean;
  variant?: LegalTextVariant;
}) => (
  <div {...stylex.props(styles.text, variant === 'reference' && styles.referenceText)}>
    {!!body.preamble.length && (
      <div id={showAnchors ? LEGAL_PREAMBLE_ID : undefined} {...stylex.props(styles.anchor)}>
        {body.preamble.map((text, index) => (
          <p
            {...stylex.props(
              styles.paragraph,
              variant === 'reference' && styles.referenceParagraph,
            )}
            key={index}
          >
            {text}
          </p>
        ))}
      </div>
    )}
    {body.sections.map((section, index) => (
      <Section
        key={section.heading}
        path={[index]}
        section={section}
        showAnchors={showAnchors}
        variant={variant}
      />
    ))}
  </div>
);
