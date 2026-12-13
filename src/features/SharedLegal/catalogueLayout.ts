import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';

import { densityTokens } from '@/styles/density.stylex';

import type { LegalDisplayPreferences } from './catalogue';

export const EMBEDDING_DONUT_SIZE = 168;

export const legalDocumentColumns = {
  title: { key: 'title', titleKey: 'sharedLegal.documentTitle' },
  identity: { key: 'identity', titleKey: 'sharedLegal.identity', width: 175 },
  date: { key: 'date', titleKey: 'sharedLegal.issueDate', width: 120 },
  status: { key: 'status', titleKey: 'sharedLegal.status', width: 170 },
  actions: { key: 'actions', listSlot: 'actions', titleKey: 'libraries.actions', width: 110 },
} as const;

export const catalogueLayout = stylex.create({
  root: {
    boxSizing: 'border-box',
    color: cssVar.colorText,
    containerType: 'inline-size',
    width: '100%',
    paddingBlockStart: densityTokens['--lobe-density-section-gap'],
    paddingBlockEnd: densityTokens['--lobe-density-section-gap'],
    paddingInline: { default: 32, [media.md]: densityTokens['--lobe-density-section-gap'] },
  },
  overview: {
    display: 'grid',
    gridTemplateColumns: {
      'default': 'repeat(2, minmax(0, 1fr))',
      '@container (max-width: 920px)': 'minmax(0, 1fr)',
    },
    gap: densityTokens['--lobe-density-section-gap'],
  },
  embeddingPanel: { containerType: 'inline-size' },
  embeddingBody: {
    alignItems: 'center',
    display: 'grid',
    gap: densityTokens['--lobe-density-section-gap'],
    gridTemplateColumns: {
      'default': `${EMBEDDING_DONUT_SIZE}px minmax(0, 1fr)`,
      '@container (max-width: 340px)': 'minmax(0, 1fr)',
    },
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: densityTokens['--lobe-density-content-gap'],
  },
  toolbarActions: { alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: 8 },
  filters: {
    display: 'grid',
    gridTemplateColumns: {
      default: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))',
      [media.sm]: 'repeat(2, minmax(0, 1fr))',
    },
    alignItems: 'end',
    gap: densityTokens['--lobe-density-content-gap'],
  },
  result: {
    color: cssVar.colorTextSecondary,
    fontSize: densityTokens['--lobe-density-font-size'],
    marginBlock: densityTokens['--lobe-density-section-gap'],
  },
  search: { flexGrow: '1', flexShrink: '1', flexBasis: '240px', maxWidth: 560, minWidth: 0 },
  searchMobile: { flexGrow: '1', flexShrink: '1', flexBasis: '0' },
  grid: {
    display: 'grid',
    gridAutoRows: '212px',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))',
    gap: densityTokens['--lobe-density-section-gap'],
  },
});

export const getCatalogueGridStyle = (columns: LegalDisplayPreferences['columns']) =>
  columns === 'auto'
    ? undefined
    : {
        gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, max(240px, calc((100% - ${Number(columns) - 1} * var(--lobe-density-section-gap)) / ${columns}))), 1fr))`,
      };
