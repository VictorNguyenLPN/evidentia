'use client';

import { cssVar } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { memo } from 'react';
import { useLocation } from 'react-router';

import { SortButton } from '@/features/Community/List/SortButton';
import { SearchComponent as StoreSearchBar } from '@/features/Community/Search';
import { UserAvatar } from '@/features/Community/UserAvatar';
import { hasCatalogPageHeader } from '@/features/Marketplace/paths';
import { NavHeader } from '@/features/NavHeader';

import { styles } from './Header/style';

const Header = memo(() => {
  const location = useLocation();
  if (hasCatalogPageHeader(location.pathname)) return <NavHeader />;
  const isHome = location.pathname === '/';

  const cssVariables: Record<string, string> = {
    '--header-border-color': cssVar.colorBorderSecondary,
  };

  return (
    <NavHeader
      className={stylex.props(styles.headerContainer).className}
      left={<StoreSearchBar />}
      style={cssVariables}
      right={
        !isHome && (
          <>
            <SortButton />
            <UserAvatar />
          </>
        )
      }
      styles={{
        left: { flex: 1 },
      }}
    />
  );
});

export default Header;
