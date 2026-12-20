import { Icon, Switch, Text } from '@lobehub/ui';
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
    gridTemplateColumns: 'minmax(2.5ch, max-content) minmax(0, 1fr) 16px',
  },
  excerpt: {
    marginBlockStart: 0,
    marginBlockEnd: `calc(${densityTokens['--lobe-density-line-height']} / 2)`,
    whiteSpace: 'pre-wrap',
    fontWeight: 400,
  },
  groupHeading: {
    color: cssVar.colorTextSecondary,
    marginBlockStart: densityTokens['--lobe-density-gap'],
    marginBlockEnd: 0,
    fontSize: densityTokens['--lobe-density-font-size'],
    fontWeight: 500,
  },
  header: {
    alignItems: 'center',
    columnGap: 12,
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 4,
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
  toggle: { alignItems: 'center', display: 'inline-flex', gap: 8, minHeight: 28 },
  text: { fontWeight: 500, overflowWrap: 'anywhere' },
});

export const AnswerReferenceSection = ({
  children,
  heading: headingOverride,
  onShowAllChange,
  showAll,
}: {
  children: ReactNode;
  heading?: string;
  onShowAllChange?: (showAll: boolean) => void;
  showAll: boolean;
}) => {
  const { t } = useTranslation('chat');
  const heading = headingOverride ?? t('publicLawSearch.sources');
  const toggleLabel = t('publicLawSearch.showAllResults');
  return (
    <section {...stylex.props(styles.section)} aria-label={heading}>
      <div {...stylex.props(styles.header)}>
        <Text strong>{heading}</Text>
        {onShowAllChange && (
          <label {...stylex.props(styles.toggle)}>
            <Text type="secondary">{toggleLabel}</Text>
            <Switch
              aria-label={toggleLabel}
              checked={showAll}
              size="small"
              onChange={onShowAllChange}
            />
          </label>
        )}
      </div>
      {children}
    </section>
  );
};

export const AnswerReferenceList = ({
  children,
  heading,
}: {
  children: ReactNode;
  heading?: string;
}) => (
  <>
    {heading && <h4 {...stylex.props(styles.groupHeading)}>{heading}</h4>}
    <ol {...stylex.props(styles.references)}>{children}</ol>
  </>
);

export const AnswerReferenceExcerpt = ({ children }: { children: string }) => (
  <p {...stylex.props(styles.excerpt)}>{children}</p>
);

interface AnswerReferenceProps {
  children: ReactNode;
  id?: string;
  number?: number;
  preview?: string;
  title: string;
}

export const AnswerReference = ({ children, id, number, preview, title }: AnswerReferenceProps) => {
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
          aria-label={
            number === undefined ? title : t('publicLawSearch.openReference', { number, title })
          }
          onClick={() => setScrollState({ autoScrollDetached: true })}
        >
          <span {...stylex.props(styles.text)}>{number === undefined ? null : `[${number}]`}</span>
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
              {number === undefined ? null : `[${number}]`}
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
