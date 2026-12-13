import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';

export const styles = stylex.create({
  absoluteContainer: { inset: 0, position: 'absolute' },
  content: { backgroundColor: cssVar.colorBgContainer, overflow: 'hidden' },
});
