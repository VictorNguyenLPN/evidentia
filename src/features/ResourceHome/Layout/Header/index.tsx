'use client';

import { memo } from 'react';

import { Nav } from '@/features/HomeSidebar/Header/components/Nav';
import { User } from '@/features/HomeSidebar/Header/components/User';
import { SideBarHeaderLayout } from '@/features/NavPanel/SideBarHeaderLayout';
import { ResourceModeToggle } from '@/features/ResourceManager/components/ResourceModeToggle';

import { CategoryMenu } from './CategoryMenu';

const Header = memo(() => {
  return (
    <>
      <SideBarHeaderLayout left={<User />} right={<ResourceModeToggle />} showBack={false} />
      <Nav />
      <CategoryMenu />
    </>
  );
});

export { Header };
