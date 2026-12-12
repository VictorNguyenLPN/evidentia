import { createSurfaceSkeleton } from '@/components/Skeleton/Surface';
import { createWorkspaceSettingsRouteMeta } from '@/features/WorkspaceSetting/routeMeta';
import { WorkspaceSettingsTabs } from '@/types/workspaceSettings';
import { dynamicElement, dynamicLayout } from '@/utils/router';

/** Workspace tabs shipped by Evidentia Web and reused by the broader platform router. */
export const webWorkspaceSettings = {
  children: [
    {
      element: dynamicElement(
        () => import('@/routes/(main)/[workspaceSlug]/settings/service-model'),
        'Desktop > Workspace > Settings > Service Model',
      ),
      handle: {
        meta: createWorkspaceSettingsRouteMeta(
          WorkspaceSettingsTabs.ServiceModel,
          createSurfaceSkeleton('form'),
        ),
      },
      path: 'service-model',
    },
    {
      element: dynamicElement(
        () => import('@/routes/(main)/[workspaceSlug]/settings/storage'),
        'Desktop > Workspace > Settings > Storage',
      ),
      handle: {
        meta: createWorkspaceSettingsRouteMeta(
          WorkspaceSettingsTabs.Storage,
          createSurfaceSkeleton('list'),
        ),
      },
      path: 'storage',
    },
    {
      element: dynamicElement(
        () => import('@/routes/(main)/[workspaceSlug]/settings/trash'),
        'Desktop > Workspace > Settings > Trash',
      ),
      handle: {
        meta: createWorkspaceSettingsRouteMeta(
          WorkspaceSettingsTabs.Trash,
          createSurfaceSkeleton('list'),
        ),
      },
      path: 'trash',
    },
    {
      element: dynamicElement(
        () => import('@/routes/(main)/[workspaceSlug]/settings/profile'),
        'Desktop > Workspace > Settings > Profile',
      ),
      handle: {
        meta: createWorkspaceSettingsRouteMeta(
          WorkspaceSettingsTabs.Profile,
          createSurfaceSkeleton('form'),
        ),
      },
      path: 'profile',
    },
    {
      element: dynamicElement(
        () => import('@/routes/(main)/[workspaceSlug]/settings/appearance'),
        'Desktop > Workspace > Settings > Appearance',
      ),
      handle: {
        meta: createWorkspaceSettingsRouteMeta(
          WorkspaceSettingsTabs.Appearance,
          createSurfaceSkeleton('form'),
        ),
      },
      path: 'appearance',
    },
    {
      element: dynamicElement(
        () => import('@/routes/(main)/[workspaceSlug]/settings/hotkey'),
        'Desktop > Workspace > Settings > Hotkey',
      ),
      handle: {
        meta: createWorkspaceSettingsRouteMeta(
          WorkspaceSettingsTabs.Hotkey,
          createSurfaceSkeleton('form'),
        ),
      },
      path: 'hotkey',
    },
    {
      element: dynamicElement(
        () => import('@/routes/(main)/[workspaceSlug]/settings/conversation'),
        'Desktop > Workspace > Settings > Conversation',
      ),
      handle: {
        meta: createWorkspaceSettingsRouteMeta(
          WorkspaceSettingsTabs.Conversation,
          createSurfaceSkeleton('form'),
        ),
      },
      path: 'conversation',
    },
    {
      element: dynamicElement(
        () => import('@/routes/(main)/[workspaceSlug]/settings/about'),
        'Desktop > Workspace > Settings > About',
      ),
      handle: {
        meta: createWorkspaceSettingsRouteMeta(
          WorkspaceSettingsTabs.About,
          createSurfaceSkeleton('form'),
        ),
      },
      path: 'about',
    },
  ],
  element: dynamicLayout(
    () => import('@/routes/(main)/[workspaceSlug]/settings/_content-layout'),
    'Desktop > Workspace > Settings > Content Layout',
    { preloadId: 'settings' },
  ),
};
