'use client';

import { BackToHomeNavItem } from '@/features/NavPanel/components/BackToHomeNavItem';
import { SideBarHeaderLayout } from '@/features/NavPanel/SideBarHeaderLayout';

const Header = () => (
  <SideBarHeaderLayout
    left={<BackToHomeNavItem hoverTextOnly paddingInline={0} />}
    paddingInline={4}
    showAccount={false}
  />
);

export { Header };
