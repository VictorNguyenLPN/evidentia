import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';

import { densityTokens } from '@/styles/density.stylex';

export const TRASH_LIST_BREAKPOINT = 800;
export const TRASH_NAME_ICON_SIZE = 28;
export const TRASH_NAME_ICON_GAP = 10;
// Match the wide table's cell gutter, then leave room for the leading icon.
export const trashNameHeaderStyle = {
  paddingInlineStart: 8 + TRASH_NAME_ICON_SIZE + TRASH_NAME_ICON_GAP,
};
const TRASH_CARD_QUERY = `@container (max-width: ${TRASH_LIST_BREAKPOINT}px)`;

export const trashListLayout = stylex.create({
  container: {
    backgroundColor: cssVar.colorBgContainer,
    borderRadius: cssVar.borderRadius,
    containerType: 'inline-size',
    overflow: 'hidden',
    paddingBlockEnd: densityTokens['--lobe-density-card-padding'],
  },
  toolbar: {
    alignItems: 'center',
    boxSizing: 'border-box',
    display: 'flex',
    flexWrap: 'wrap',
    gap: densityTokens['--lobe-density-content-gap'],
    justifyContent: 'space-between',
    minHeight: densityTokens['--lobe-density-toolbar-height'],
    paddingBlockEnd: densityTokens['--lobe-density-content-gap'],
  },
  footer: {
    display: 'flex',
    justifyContent: 'flex-end',
    paddingBlockStart: densityTokens['--lobe-density-content-gap'],
    paddingInline: { default: 24, [TRASH_CARD_QUERY]: 16 },
  },
  title: {
    overflow: 'hidden',
    fontWeight: 500,
    textOverflow: 'ellipsis',
    whiteSpace: { default: 'nowrap', [TRASH_CARD_QUERY]: 'normal' },
    display: { default: null, [TRASH_CARD_QUERY]: '-webkit-box' },
    WebkitBoxOrient: { default: null, [TRASH_CARD_QUERY]: 'vertical' },
    WebkitLineClamp: { default: null, [TRASH_CARD_QUERY]: '2' },
    overflowWrap: { default: null, [TRASH_CARD_QUERY]: 'anywhere' },
  },
});
