'use client';

import { memo } from 'react';

import { BackToHomeNavItem } from '@/features/NavPanel/components/BackToHomeNavItem';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { SideBarHeaderLayout } from '@/features/NavPanel/SideBarHeaderLayout';
import { ResourceModeToggle } from '@/features/ResourceManager/components/ResourceModeToggle';

import { CategoryMenu } from './CategoryMenu';

const Header = memo(({ legacy = false }: { legacy?: boolean }) => {
  const { panelPaddingInline } = useNavItemMetrics();

  return (
    <>
      <SideBarHeaderLayout
        left={<BackToHomeNavItem hoverTextOnly paddingInline={0} />}
        paddingInline={panelPaddingInline}
        right={legacy ? <ResourceModeToggle /> : undefined}
        showAccount={false}
      />
      <CategoryMenu />
    </>
  );
});

export { Header };
