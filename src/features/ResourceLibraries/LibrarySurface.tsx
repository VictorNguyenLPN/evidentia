'use client';

import { Flexbox } from '@lobehub/ui';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { PageHeader } from '@/features/NavHeader/PageHeader';
import { densityTokens } from '@/styles/density.stylex';

export const libraryContentStyles = stylex.create({
  width: { boxSizing: 'border-box', marginInline: 'auto', maxWidth: '1440px', width: '100%' },
});

const styles = stylex.create({
  content: {
    paddingBlock: densityTokens['--lobe-density-section-gap'],
    paddingInline: { default: 32, [media.md]: 16 },
  },
  scroll: { flex: '1', minHeight: 0, overflowY: 'auto' },
});

export const LibrarySurface = ({
  children,
  header,
  main = true,
  title,
}: {
  children: ReactNode;
  header?: ReactNode;
  main?: boolean;
  title?: string;
}) => {
  const Content = main ? 'main' : 'div';
  return (
    <Flexbox height={'100%'}>
      {header ?? (title !== undefined && <PageHeader heading={title} />)}
      <Content {...stylex.props(styles.scroll)}>
        <div {...stylex.props(libraryContentStyles.width, styles.content)}>{children}</div>
      </Content>
    </Flexbox>
  );
};
