'use client';

import { NavPanelPortal } from '@/features/NavPanel/NavPanelPortal';

import { PageSidebarContent as SidebarContent } from './SidebarContent';

const Sidebar = () => (
  <NavPanelPortal navKey="page">
    <SidebarContent />
  </NavPanelPortal>
);

export { Sidebar };
