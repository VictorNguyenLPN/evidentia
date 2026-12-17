'use client';

import { createContext, type ReactNode, Suspense, use } from 'react';

import NavPanelUpgradeEntry from '@/business/client/features/NavPanelUpgradeEntry';
import { Footer } from '@/features/HomeSidebar/Footer';

export const NavPanelFooterContext = createContext<ReactNode>(undefined);

export const NavPanelFooter = ({ desktop = false }: { desktop?: boolean }) => {
  const footer = use(NavPanelFooterContext);
  if (footer !== undefined) return footer;
  if (!desktop) return <Footer />;

  return (
    <>
      <Suspense fallback={null}>
        <NavPanelUpgradeEntry />
      </Suspense>
      <Suspense>
        <Footer />
      </Suspense>
    </>
  );
};
