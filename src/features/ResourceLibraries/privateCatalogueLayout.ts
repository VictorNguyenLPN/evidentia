import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';

import { densityTokens } from '@/styles/density.stylex';

export const privateCatalogueLayout = stylex.create({
  actions: {
    flexShrink: 0,
    gap: 8,
    marginInlineStart: 'auto',
  },
  actionLabel: { display: { default: 'inline', [media.sm]: 'none' } },
  actionButton: { width: { default: 'auto', [media.sm]: 36 } },
  createSkeleton: { width: { default: 110, [media.sm]: 36 } },
  filter: {
    flexShrink: 0,
    width: { default: 136, [media.sm]: 'clamp(88px, 27.5vw, 106px)' },
  },
  filterLabel: {
    clipPath: 'inset(50%)',
    height: 1,
    overflow: 'hidden',
    position: 'absolute',
    whiteSpace: 'nowrap',
    width: 1,
  },
  search: { flexBasis: '0%', flexGrow: 1, maxWidth: 520, minWidth: 0 },
  toolbar: {
    alignItems: 'center',
    display: 'flex',
    gap: { default: densityTokens['--lobe-density-content-gap'], [media.sm]: 8 },
  },
  uploadSkeleton: { width: { default: 92, [media.sm]: 36 } },
});
