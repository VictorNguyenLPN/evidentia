import * as stylex from '@stylexjs/stylex';

export const fieldLabelStyles = stylex.create({
  visuallyHidden: {
    clipPath: 'inset(50%)',
    height: 1,
    overflow: 'hidden',
    position: 'absolute',
    whiteSpace: 'nowrap',
    width: 1,
  },
});
