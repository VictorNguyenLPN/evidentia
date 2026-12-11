'use client';

import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';

import { NavHeader } from '@/features/NavHeader';
import { densityTokens } from '@/styles/density.stylex';

const styles = stylex.create({
  content: {
    boxSizing: 'border-box',
    marginInline: 'auto',
    maxWidth: '1440px',
    paddingBlock: densityTokens['--lobe-density-section-gap'],
    paddingInline: { default: 32, [media.md]: 16 },
    width: '100%',
  },
  scroll: { flex: '1', minHeight: 0, overflowY: 'auto' },
  title: {
    fontSize: 'inherit',
    fontWeight: 'inherit',
    marginBlock: 0,
    marginInlineStart: 8,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
});

export const LibrarySurface = ({
  children,
  header = true,
  right,
  title,
}: {
  children: ReactNode;
  header?: boolean;
  right?: ReactNode;
  title: string;
}) => {
  const Content = header ? 'main' : 'div';
  return (
    <Flexbox height={'100%'}>
      {header && (
        <NavHeader
          as="header"
          left={<h1 {...stylex.props(styles.title)}>{title}</h1>}
          right={right}
          style={{ borderBlockEnd: `1px solid ${cssVar.colorBorderSecondary}` }}
        />
      )}
      <Content {...stylex.props(styles.scroll)}>
        <div {...stylex.props(styles.content)}>{children}</div>
      </Content>
    </Flexbox>
  );
};

/** Account resources use the personal transport scope even after a workspace deep link. */
export const PersonalLibraryScope = ({ children }: { children: ReactNode }) => {
  const { hash, pathname, search } = useLocation();
  const personalPath = pathname.replace(/^\/[^/]+(?=\/resource(?:\/|$))/, '');
  return personalPath === pathname ? (
    children
  ) : (
    <Navigate replace to={{ hash, pathname: personalPath, search }} />
  );
};
