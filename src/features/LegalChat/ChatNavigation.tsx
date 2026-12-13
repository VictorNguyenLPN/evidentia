import * as stylex from '@stylexjs/stylex';

import { NavHeader } from '@/features/NavHeader';

const styles = stylex.create({
  navigation: { insetBlockStart: 0, insetInlineStart: 0, position: 'absolute', zIndex: 2 },
});

export const ChatNavigation = () => (
  <NavHeader
    className={stylex.props(styles.navigation).className}
    left={null}
    width="max-content"
  />
);
