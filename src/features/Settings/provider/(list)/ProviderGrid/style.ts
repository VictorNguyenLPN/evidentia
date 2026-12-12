import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';

export const styles = stylex.create({
  containerDark: {
    position: 'relative',
    overflow: 'hidden',
    height: '100%',
    borderRadius: '12px',
    backgroundColor: cssVar.colorBgContainer,
    backgroundImage: 'none',
    boxShadow: {
      'default': `0 0 1px 1px ${cssVar.colorFillQuaternary} inset`,
      ':hover': `0 0 1px 1px ${cssVar.colorFillSecondary} inset`,
    },
    transition: `box-shadow 0.2s ${cssVar.motionEaseInOut}`,
  },
  containerLight: {
    position: 'relative',
    overflow: 'hidden',
    height: '100%',
    borderRadius: '12px',
    backgroundColor: cssVar.colorBgContainer,
    backgroundImage: 'none',
    boxShadow: {
      'default': `0 0 1px 1px ${cssVar.colorFillSecondary} inset`,
      ':hover': `0 0 1px 1px ${cssVar.colorFill} inset`,
    },
    transition: `box-shadow 0.2s ${cssVar.motionEaseInOut}`,
  },
  desc: {
    minHeight: '44px',
    marginBlockEnd: '0 !important',
    color: cssVar.colorTextDescription,
  },
  dragHandle: {
    borderWidth: 0,
    cursor: { 'default': 'grab', ':active': 'grabbing', ':disabled': 'default' },
    flexShrink: 0,
    paddingBlock: 0,
    paddingInline: 0,
    touchAction: 'none',
  },
  priorityBadge: {
    backgroundColor: cssVar.colorFillSecondary,
    color: cssVar.colorText,
    fontVariantNumeric: 'tabular-nums',
    fontWeight: 600,
  },
  sortableCard: {
    minWidth: 0,
    position: 'relative',
  },
  sortableCardDragging: {
    zIndex: 1,
  },
});
