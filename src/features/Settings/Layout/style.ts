import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';

export const SETTINGS_SIDEBAR_PADDING_INLINE = 4;

export const styles = stylex.create({
  mainContainer: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: cssVar.colorBgContainer,
    backgroundImage: 'none',
  },
  homeLink: {
    borderRadius: cssVar.borderRadiusSM,
    color: { 'default': cssVar.colorTextSecondary, ':hover': cssVar.colorText },
    minWidth: 0,
    outlineOffset: -2,
    textDecoration: 'none',
  },
});
