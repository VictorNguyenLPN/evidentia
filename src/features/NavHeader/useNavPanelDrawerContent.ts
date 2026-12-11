import { type ReactNode, useSyncExternalStore } from 'react';

import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import {
  getNavPanelRegistrySnapshot,
  subscribeNavPanelRegistry,
} from '@/features/NavPanel/registry';
import { resolveNavPanelKey } from '@/features/NavPanel/routeKey';
import { useActiveLocation } from '@/hooks/useActiveLocation';

/**
 * The sidebar the active route registered through `NavPanelPortal`, for the
 * mobile drawer. The separate mobile SPA already shows its home navigation
 * as a page. Responsive Web can fall back to the home sidebar.
 */
export const useNavPanelDrawerContent = (includeHome = false): ReactNode | undefined => {
  const { pathname } = useActiveLocation();
  const navKey = resolveNavPanelKey(pathname, useActiveWorkspaceSlug());

  const getContent = () => {
    const registry = getNavPanelRegistrySnapshot();
    if (navKey === 'home' && !includeHome) return;
    return registry.get(navKey)?.node ?? (includeHome ? registry.get('home')?.node : undefined);
  };

  return useSyncExternalStore(subscribeNavPanelRegistry, getContent, getContent);
};
