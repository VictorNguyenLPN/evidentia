'use client';

import { Settings } from 'lucide-react';
import type { RouteObject } from 'react-router';

import { WorkspaceProviderRedirect } from '@/features/WorkspaceSetting/ProviderRedirect';
import { legacySettingsMarketplaceRedirects } from '@/spa/router/marketplaceRoutes';
import { routeMeta } from '@/spa/router/routeMeta';
import { workspaceSettingsContentRoute } from '@/spa/router/workspaceSettingsRoutes';
import { dynamicElement } from '@/utils/router';

/**
 * `/:slug/settings/*` on mobile: the mobile settings menu, then every padded
 * desktop tab from `workspaceSettingsContentRoute` (so a tab added there is
 * mounted here too), then the full-bleed tabs desktop mounts beside them.
 * Mobile renders them under the mobile settings header instead of the desktop
 * sidebar + content layout.
 */
export const mobileWorkspaceSettingsChildren: RouteObject[] = [
  {
    element: dynamicElement(
      () => import('@/routes/(mobile)/[workspaceSlug]/settings'),
      'Mobile > Workspace > Settings > Index',
    ),
    handle: { meta: routeMeta({ icon: Settings, titleKey: 'navigation.settings' }) },
    index: true,
  },
  ...(workspaceSettingsContentRoute.children ?? []),
  {
    element: <WorkspaceProviderRedirect />,
    handle: { meta: routeMeta({ titleKey: 'navigation.settings' }) },
    path: 'provider/*',
  },
  // Moved to `/:slug/marketplace/skill/installed` and `/:slug/marketplace/connector`.
  ...legacySettingsMarketplaceRedirects,
];
