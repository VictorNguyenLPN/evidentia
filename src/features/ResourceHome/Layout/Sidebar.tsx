'use client';

import { NavPanelPortal } from '@/features/NavPanel/NavPanelPortal';

import { ResourceSidebarContent as SidebarContent } from './SidebarContent';

const Sidebar = () => (
  <NavPanelPortal navKey="resource">
    <SidebarContent />
  </NavPanelPortal>
);

export { Sidebar };
