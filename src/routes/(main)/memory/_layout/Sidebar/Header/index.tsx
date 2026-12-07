'use client';

import { type PropsWithChildren } from 'react';
import { memo } from 'react';

import { SideBarHeaderLayout } from '@/features/NavPanel/SideBarHeaderLayout';

import Nav from './Nav';

const Header = memo<PropsWithChildren>(() => {
  return (
    <>
      <SideBarHeaderLayout />
      <Nav />
    </>
  );
});

export default Header;
