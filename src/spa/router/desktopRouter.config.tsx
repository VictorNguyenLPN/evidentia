'use client';

import { HomeIcon } from 'lucide-react';
import type { RouteObject } from 'react-router';

import { settingsRouteMeta } from '@/features/Settings/features/routeMeta';
import { workspaceHomeRouteMeta } from '@/features/Workspace/routeMeta';
import { WorkspaceProviderRedirect } from '@/features/WorkspaceSetting/ProviderRedirect';
import { StaticLoadingHold } from '@/spa/StaticLoadingHold';
import { dynamicElement, dynamicLayout, ErrorBoundary, redirectElement } from '@/utils/router';

import { adminRoute } from './adminRoute';
import { evalRoute } from './evalRoutes';
import { LegacyDocumentRedirect } from './LegacyDocumentRedirect';
import { legalLibraryRoutes } from './legalLibraryRoutes';
import { LegalRouteGuard } from './LegalRouteGuard';
import { onboardingRoute } from './onboardingRoute';
import { NoRouteSkeleton, routeMeta } from './routeMeta';
import { webWorkspaceSettings } from './webWorkspaceSettings';
import { withSegmentFallback } from './withSegmentFallback';

const sharedChildren: RouteObject[] = [
  ...legalLibraryRoutes,
  evalRoute,
  {
    path: 'agent/:aid/:topicId?',
    element: dynamicElement(() => import('@/routes/(main)/agent/_layout'), 'Legacy chat'),
    handle: { legacyRedirect: true },
  },
  ...['resource/*', 'page/*'].map((path) => ({
    path,
    element: <LegacyDocumentRedirect />,
    handle: { legacyRedirect: true },
  })),
];

const personalSettings: RouteObject = {
  path: 'settings',
  element: dynamicLayout(() => import('@/routes/(main)/settings/_layout'), 'Web > Settings'),
  handle: { meta: settingsRouteMeta },
  children: [
    {
      index: true,
      element: dynamicElement(
        () => import('@/routes/(main)/settings/_index'),
        'Web > Settings > Index',
      ),
    },
    { path: 'provider/*', element: redirectElement('/settings/service-model') },
    {
      path: ':tab/:sub?',
      element: dynamicElement(() => import('@/routes/(main)/settings'), 'Web > Settings > Tab'),
      handle: { meta: settingsRouteMeta },
    },
  ],
};

const routes: RouteObject[] = [
  {
    index: true,
    handle: {
      meta: routeMeta({
        icon: HomeIcon,
        Skeleton: NoRouteSkeleton,
        tabTitleKey: 'navigation.home',
        titleKey: 'navigation.home',
      }),
    },
  },
  ...sharedChildren,
  personalSettings,
  adminRoute,
  {
    path: ':workspaceSlug',
    element: dynamicLayout(
      () => import('@/routes/(main)/[workspaceSlug]/_layout'),
      'Web > Workspace',
    ),
    children: [
      { index: true, handle: { meta: workspaceHomeRouteMeta } },
      ...sharedChildren,
      {
        path: 'settings',
        element: dynamicLayout(
          () => import('@/routes/(main)/[workspaceSlug]/settings/_layout'),
          'Web > Workspace > Settings',
        ),
        handle: { meta: settingsRouteMeta },
        children: [
          { index: true, element: redirectElement('profile') },
          { path: 'provider/*', element: <WorkspaceProviderRedirect /> },
          webWorkspaceSettings,
        ],
      },
    ],
  },
  { path: '*', element: redirectElement('/') },
];

export const createMainAreaChildren = () => [...routes];
export const mainAreaMetaRoutes: RouteObject[] = [{ children: routes, path: '/' }];

export const desktopRoutes: RouteObject[] = [
  {
    path: '/',
    children: withSegmentFallback(routes),
    element: dynamicLayout(() => import('@/routes/(main)/_layout'), 'Web > Main', {
      fallback: <StaticLoadingHold />,
    }),
    errorElement: <ErrorBoundary />,
  },
  onboardingRoute,
].map((route) => ({ ...route, element: <LegalRouteGuard>{route.element}</LegalRouteGuard> }));
