import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';

import { densityTokens } from '@/styles/density.stylex';

const narrowToolbar = '@container (max-width: 920px)';

export const privateCatalogueLayout = stylex.create({
  actions: {
    gap: 8,
    gridColumnEnd: 'actions',
    gridColumnStart: 'actions',
    gridRowEnd: 'actions',
    gridRowStart: 'actions',
    marginInlineStart: 'auto',
  },
  actionLabel: { display: { default: 'inline', [media.sm]: 'none' } },
  actionButton: { width: { default: 'auto', [media.sm]: 36 } },
  createSkeleton: { width: { default: 110, [media.sm]: 36 } },
  container: { containerType: 'inline-size' },
  filter: {
    gridColumnEnd: 'filter',
    gridColumnStart: 'filter',
    gridRowEnd: 'filter',
    gridRowStart: 'filter',
    minWidth: 0,
    overflowX: 'auto',
    paddingBlock: 3,
    scrollbarWidth: 'thin',
  },
  filterSkeleton: { width: { default: 520, [narrowToolbar]: '100%' } },
  search: {
    gridColumnEnd: 'search',
    gridColumnStart: 'search',
    gridRowEnd: 'search',
    gridRowStart: 'search',
    minWidth: 0,
  },
  toolbar: {
    alignItems: 'center',
    display: 'grid',
    gap: { default: densityTokens['--lobe-density-content-gap'], [narrowToolbar]: 8 },
    gridTemplateAreas: {
      default: '"search filter actions"',
      [narrowToolbar]: '"search actions" "filter filter"',
    },
    gridTemplateColumns: {
      default: 'minmax(120px, 520px) max-content 1fr',
      [narrowToolbar]: 'minmax(0, 1fr) auto',
    },
  },
  uploadSkeleton: { width: { default: 92, [media.sm]: 36 } },
});
