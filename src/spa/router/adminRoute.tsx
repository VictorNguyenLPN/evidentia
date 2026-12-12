import { ShieldCheckIcon } from 'lucide-react';
import type { RouteObject } from 'react-router';

import { RouteSegmentSkeleton } from '@/components/Skeleton/RouteSegment';
import { ProviderSettingsSkeleton } from '@/components/Skeleton/Settings/Provider';
import { ServiceModelFormSkeleton } from '@/components/Skeleton/Settings/tabs/ServiceModel';
import { createSurfaceSkeleton } from '@/components/Skeleton/Surface';
import { adminSections } from '@/features/Admin/sections';
import { routeMeta } from '@/spa/router/routeMeta';
import { dynamicElement, ErrorBoundary } from '@/utils/router';

export const adminRoute: RouteObject = {
  children: [
    {
      element: dynamicElement(() => import('@/routes/(main)/admin'), 'SystemOverview', {
        fallback: <RouteSegmentSkeleton />,
      }),
      handle: { meta: routeMeta(adminSections.overview) },
      index: true,
    },
    {
      element: dynamicElement(() => import('@/routes/(main)/admin/users'), 'UserManagement', {
        fallback: <RouteSegmentSkeleton />,
      }),
      handle: { meta: routeMeta(adminSections.users) },
      path: adminSections.users.segment,
    },
    {
      element: dynamicElement(() => import('@/routes/(main)/admin/provider'), 'AdminProvider', {
        fallback: <RouteSegmentSkeleton />,
      }),
      handle: {
        meta: routeMeta({ ...adminSections.provider, Skeleton: ProviderSettingsSkeleton }),
      },
      path: `${adminSections.provider.segment}/:providerId?`,
    },
    {
      element: dynamicElement(
        () => import('@/routes/(main)/admin/service-model'),
        'AdminServiceModel',
        {
          fallback: <ServiceModelFormSkeleton />,
        },
      ),
      handle: { meta: routeMeta(adminSections.serviceModel) },
      path: adminSections.serviceModel.segment,
    },
    {
      element: dynamicElement(
        () => import('@/routes/(main)/admin/database'),
        'DatabaseManagement',
        {
          fallback: <RouteSegmentSkeleton />,
        },
      ),
      handle: { meta: routeMeta(adminSections.database) },
      path: adminSections.database.segment,
    },
  ],
  element: dynamicElement(() => import('@/routes/(main)/admin/_layout'), 'AdminLayout', {
    fallback: <RouteSegmentSkeleton />,
  }),
  errorElement: <ErrorBoundary />,
  handle: {
    meta: routeMeta({
      icon: ShieldCheckIcon,
      Skeleton: createSurfaceSkeleton('list'),
      titleKey: 'admin.title',
    }),
  },
  path: 'admin',
};
