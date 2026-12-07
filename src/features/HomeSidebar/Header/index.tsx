'use client';

import { SideBarHeaderLayout } from '@/features/NavPanel/SideBarHeaderLayout';

import { HeaderActions } from './components/HeaderActions';
import { Nav } from './components/Nav';

const Header = () => {
  return (
    <>
      <SideBarHeaderLayout right={<HeaderActions />} />
      <Nav />
    </>
  );
};

export { Header };
