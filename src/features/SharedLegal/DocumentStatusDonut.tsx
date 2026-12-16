import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { sx } from '@/styles/sx';
import type { SharedLegalDocumentSummary } from '@/types/legalDocument';

import { catalogueLayout } from './catalogueLayout';

const styles = stylex.create({
  body: { marginBlockStart: 8 },
  ring: {
    aspectRatio: '1',
    display: 'grid',
    justifySelf: 'center',
    maxWidth: '100%',
    placeItems: 'center',
    position: 'relative',
  },
  arcs: {
    borderRadius: '50%',
    inset: 0,
    maskImage: 'radial-gradient(farthest-side, transparent 83%, black 84%)',
    position: 'absolute',
  },
  total: { display: 'grid', justifyItems: 'center', textAlign: 'center', width: '72%' },
  totalValue: {
    fontSize: 26,
    fontVariantNumeric: 'tabular-nums',
    fontWeight: 600,
    lineHeight: 1.15,
  },
  totalLabel: {
    color: cssVar.colorTextSecondary,
    fontSize: 12,
    lineHeight: 1.25,
    overflowWrap: 'anywhere',
  },
  legend: {
    display: 'grid',
    gap: 4,
    listStyle: 'none',
    margin: 0,
    padding: 0,
  },
  legendRow: {
    alignItems: 'baseline',
    display: 'grid',
    fontSize: 13,
    columnGap: 7,
    rowGap: 1,
    gridTemplateColumns: {
      'default': '8px minmax(0, 1fr) auto',
      '@container (max-width: 230px)': '8px minmax(0, 1fr)',
    },
    lineHeight: 1.4,
  },
  dot: { borderRadius: '50%', height: 8, width: 8 },
  label: { overflowWrap: 'anywhere' },
  value: {
    color: cssVar.colorTextSecondary,
    fontVariantNumeric: 'tabular-nums',
    gridColumn: { 'default': null, '@container (max-width: 230px)': '2' },
    whiteSpace: 'nowrap',
  },
});

const statusColors = new Map([
  ['Còn hiệu lực', cssVar.colorSuccess],
  ['Hết hiệu lực toàn bộ', cssVar.colorError],
  ['Hết hiệu lực một phần', cssVar.colorWarning],
  ['Chưa có hiệu lực', cssVar.colorInfo],
  ['Ngưng hiệu lực', cssVar.purple],
  ['Không còn phù hợp', cssVar.yellow],
]);

export const DocumentStatusDonut = ({ documents }: { documents: SharedLegalDocumentSummary[] }) => {
  const { i18n, t } = useTranslation('file');
  const headingId = useId();
  const counts = new Map<string | null, number>();
  for (const { effectStatus } of documents) {
    const status = effectStatus || null;
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }

  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
  const percent = new Intl.NumberFormat(i18n.resolvedLanguage, {
    maximumFractionDigits: 1,
    style: 'percent',
  });
  const segments = [];
  let cumulative = 0;
  for (const [status, count] of [...counts].sort(([, a], [, b]) => b - a)) {
    const start = (cumulative / documents.length) * 100;
    cumulative += count;
    const end = (cumulative / documents.length) * 100;
    const color = (status && statusColors.get(status)) || cssVar.colorTextTertiary;
    segments.push({
      color,
      count,
      share: count / documents.length,
      status,
      stop: `${color} ${start}%, ${color} ${end}%`,
    });
  }

  return (
    <section aria-labelledby={headingId} {...stylex.props(catalogueLayout.overviewPanel)}>
      <h2 id={headingId} {...stylex.props(catalogueLayout.overviewHeading)}>
        {t('sharedLegal.statusOverview')}
      </h2>
      <div {...stylex.props(catalogueLayout.overviewBody, styles.body)}>
        <div {...stylex.props(styles.ring, catalogueLayout.overviewDonut)}>
          <div
            aria-hidden
            {...sx(styles.arcs, {
              backgroundImage: `conic-gradient(${segments.map(({ stop }) => stop).join(', ')})`,
            })}
          />
          <div {...stylex.props(styles.total)}>
            <span {...stylex.props(styles.totalValue)}>{number.format(documents.length)}</span>
            <span {...stylex.props(styles.totalLabel)}>{t('sharedLegal.documentTotal')}</span>
          </div>
        </div>
        <ul {...stylex.props(styles.legend)}>
          {segments.map(({ color, count, share, status }) => (
            <li key={status ?? ''} {...stylex.props(styles.legendRow)}>
              <span aria-hidden {...sx(styles.dot, { backgroundColor: color })} />
              <span {...stylex.props(styles.label)}>{status ?? t('sharedLegal.unknown')}</span>
              <span {...stylex.props(styles.value)}>
                {number.format(count)} · {percent.format(share)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
