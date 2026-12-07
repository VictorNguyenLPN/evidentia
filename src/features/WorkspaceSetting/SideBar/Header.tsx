'use client';

import { BackToHomeNavItem } from '@/features/NavPanel/components/BackToHomeNavItem';
import { SideBarHeaderLayout } from '@/features/NavPanel/SideBarHeaderLayout';

const Header = () => (
  <>
    <SideBarHeaderLayout />
    <BackToHomeNavItem />
  </>
);

export { Header };
