import { SidebarBrand } from '@/features/HomeSidebar/Header/SidebarBrand';
import { SideBarLayout } from '@/features/NavPanel/SideBarLayout';

import { Body } from './Body';

const SidebarContent = () => {
  return <SideBarLayout body={<Body />} header={<SidebarBrand />} />;
};

export { SidebarContent };
