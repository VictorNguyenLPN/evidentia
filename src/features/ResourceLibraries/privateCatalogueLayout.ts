import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';

import { densityTokens } from '@/styles/density.stylex';

export const privateCatalogueLayout = stylex.create({
  actions: { flexShrink: 0, gap: 8, marginInlineStart: 'auto' },
  actionLabel: { display: { default: 'inline', [media.sm]: 'none' } },
  actionButton: { width: { default: 'auto', [media.sm]: 36 } },
  createSkeleton: { width: { default: 110, [media.sm]: 36 } },
  modeBar: {
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  panel: { gap: 12, paddingBlockStart: densityTokens['--lobe-density-gap'] },
  search: { minWidth: 0 },
  toolbar: {
    alignItems: 'center',
    display: 'grid',
    gap: { default: densityTokens['--lobe-density-content-gap'], [media.sm]: 8 },
    gridTemplateColumns: { default: 'minmax(0, 1fr) 160px', [media.sm]: 'minmax(0, 1fr) 120px' },
    maxWidth: 720,
  },
  uploadSkeleton: { width: { default: 92, [media.sm]: 36 } },
});
