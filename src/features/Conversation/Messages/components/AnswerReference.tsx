import { Icon, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ChevronRight } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { densityTokens } from '@/styles/density.stylex';

import { useConversationStore } from '../../store';

const styles = stylex.create({
  body: { color: cssVar.colorTextSecondary, minWidth: 0 },
  bodyRow: { display: 'grid', paddingBlockEnd: densityTokens['--lobe-density-gap'] },
  chevronOpen: { transform: 'rotate(90deg)' },
  citation: {
    color: `color-mix(in srgb, ${cssVar.colorPrimaryTextActive} 70%, ${cssVar.colorText})`,
    textDecoration: { 'default': 'none', ':hover': 'underline', ':focus-visible': 'underline' },
    textUnderlineOffset: '0.15em',
    whiteSpace: 'nowrap',
  },
  columns: {
    alignItems: 'start',
    columnGap: densityTokens['--lobe-density-gap'],
    gridTemplateColumns: 'max-content minmax(0, 1fr) 16px',
  },
  excerpt: {
    marginBlockStart: 0,
    marginBlockEnd: `calc(${densityTokens['--lobe-density-line-height']} / 2)`,
    whiteSpace: 'pre-wrap',
    fontWeight: 400,
  },
  label: { display: 'block' },
  lines: { minWidth: 0 },
  numberSpacer: { visibility: 'hidden' },
  preview: {
    color: cssVar.colorTextSecondary,
    display: 'block',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  reference: {
    fontSize: densityTokens['--lobe-density-font-size'],
    lineHeight: densityTokens['--lobe-density-line-height'],
    scrollMarginBlock: 16,
  },
  references: { listStyle: 'none', margin: 0, padding: 0 },
  section: { paddingBlockStart: 12 },
  summary: {
    backgroundColor: { 'default': 'transparent', ':hover': cssVar.colorFillTertiary },
    borderRadius: cssVar.borderRadius,
    cursor: 'pointer',
    display: { 'default': 'grid', '::-webkit-details-marker': 'none' },
    listStyle: 'none',
    paddingBlock: densityTokens['--lobe-density-gap'],
  },
  text: { fontWeight: 500, overflowWrap: 'anywhere' },
});

export const AnswerReferenceSection = ({
  children,
  legacy,
}: {
  children?: ReactNode;
  legacy?: ReactNode;
}) => {
  const { t } = useTranslation('chat');
  const heading = t('publicLawSearch.sources');
  return (
    <section {...stylex.props(styles.section)} aria-label={heading}>
      <Text strong>{heading}</Text>
      {children && <ol {...stylex.props(styles.references)}>{children}</ol>}
      {legacy}
    </section>
  );
};

export const AnswerReferenceExcerpt = ({ children }: { children: string }) => (
  <p {...stylex.props(styles.excerpt)}>{children}</p>
);

interface AnswerReferenceProps {
  accessibleTitle?: string;
  children: ReactNode;
  id: string;
  number: number;
  preview?: string;
  title: string;
}

export const AnswerReference = ({
  accessibleTitle,
  children,
  id,
  number,
  preview,
  title,
}: AnswerReferenceProps) => {
  const { t } = useTranslation('chat');
  const [open, setOpen] = useState(false);
  const setScrollState = useConversationStore((s) => s.setScrollState);
  return (
    <li>
      <details
        id={id}
        {...stylex.props(styles.reference)}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary
          {...stylex.props(styles.columns, styles.summary)}
          aria-label={t('publicLawSearch.openReference', {
            number,
            title: accessibleTitle ?? title,
          })}
          onClick={() => setScrollState({ autoScrollDetached: true })}
        >
          <span {...stylex.props(styles.text)}>[{number}]</span>
          <span {...stylex.props(styles.lines)}>
            <span {...stylex.props(styles.label, styles.text)}>{title}</span>
            {!open && preview && <span {...stylex.props(styles.preview)}>{preview}</span>}
          </span>
          <Icon
            className={stylex.props(open && styles.chevronOpen).className}
            icon={ChevronRight}
            size={16}
          />
        </summary>
        {open && (
          <div {...stylex.props(styles.columns, styles.bodyRow)}>
            <span aria-hidden {...stylex.props(styles.text, styles.numberSpacer)}>
              [{number}]
            </span>
            <div {...stylex.props(styles.body, styles.text)}>{children}</div>
          </div>
        )}
      </details>
    </li>
  );
};

export const AnswerReferenceCitation = ({
  href,
  number,
  target,
  title,
}: {
  href: string;
  number: number;
  target: string;
  title?: string;
}) => {
  const { t } = useTranslation('chat');
  const setScrollState = useConversationStore((s) => s.setScrollState);
  return (
    <a
      {...stylex.props(styles.citation)}
      aria-label={t('publicLawSearch.openReference', { number, title })}
      href={href}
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
      [{number}]
    </a>
  );
};
