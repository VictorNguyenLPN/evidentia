import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { NavHeader } from './index';

const styles = stylex.create({
  heading: {
    fontSize: 'inherit',
    fontWeight: 'inherit',
    marginBlock: 0,
    marginInlineStart: 8,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
});

export const PageHeader = ({
  heading,
  left,
  right,
}: {
  heading?: string;
  left?: ReactNode;
  right?: ReactNode;
}) => (
  <NavHeader
    as="header"
    right={right}
    left={
      heading === undefined ? (left ?? null) : <h1 {...stylex.props(styles.heading)}>{heading}</h1>
    }
    style={{
      backgroundColor: cssVar.colorBgContainer,
      borderBlockEnd: `1px solid ${cssVar.colorBorderSecondary}`,
    }}
  />
);
