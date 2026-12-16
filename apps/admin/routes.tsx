import * as stylex from '@stylexjs/stylex';
import { ShieldCheckIcon } from 'lucide-react';
import { type ComponentType, lazy, type ReactNode, Suspense, useLayoutEffect } from 'react';
import type { RouteObject } from 'react-router';
import { Navigate, useRouteError } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { RouteSegmentSkeleton } from '@/components/Skeleton/RouteSegment';
import { ProviderSettingsSkeleton } from '@/components/Skeleton/Settings/Provider';
import { ServiceModelFormSkeleton } from '@/components/Skeleton/Settings/tabs/ServiceModel';
import { createSurfaceSkeleton } from '@/components/Skeleton/Surface';
import { MAX_WIDTH } from '@/const/layoutTokens';
import { adminSections } from '@/features/Admin/sections';
import { removeStaticLoadingScreen } from '@/spa/loadingScreen';
import { routeMeta } from '@/spa/router/routeMeta';

const styles = stylex.create({
  serviceModel: (maxWidth: string) => ({ marginInline: 'auto', maxWidth, width: '100%' }),
});

const adminPage = (
  load: () => Promise<{ default: ComponentType }>,
  fallback: ReactNode = <RouteSegmentSkeleton />,
) => {
  const Page = lazy(load);
  return (
    <Suspense fallback={fallback}>
      <Page />
    </Suspense>
  );
};

const AdminRouteError = () => {
  const error = useRouteError();
  useLayoutEffect(() => removeStaticLoadingScreen({ force: true }), []);
  return <AsyncError error={error} variant="page" onRetry={() => window.location.reload()} />;
};

const adminRoute: RouteObject = {
  children: [
    {
      element: adminPage(() => import('./pages')),
      handle: { meta: routeMeta(adminSections.overview) },
      index: true,
    },
    {
      element: adminPage(() => import('./pages/users')),
      handle: { meta: routeMeta(adminSections.users) },
      path: adminSections.users.segment,
    },
    {
      element: adminPage(() => import('./pages/provider'), <ProviderSettingsSkeleton />),
      handle: {
        meta: routeMeta({ ...adminSections.provider, Skeleton: ProviderSettingsSkeleton }),
      },
      path: `${adminSections.provider.segment}/:providerId?`,
    },
    {
      element: (
        <div {...stylex.props(styles.serviceModel(`${MAX_WIDTH}px`))}>
          {adminPage(() => import('./pages/service-model'), <ServiceModelFormSkeleton />)}
        </div>
      ),
      handle: { meta: routeMeta(adminSections.serviceModel) },
      path: adminSections.serviceModel.segment,
    },
    {
      element: adminPage(() => import('./pages/database')),
      handle: { meta: routeMeta(adminSections.database) },
      path: adminSections.database.segment,
    },
    {
      element: adminPage(() => import('./pages/operations')),
      handle: { meta: routeMeta(adminSections.operations) },
      path: adminSections.operations.segment,
    },
    {
      element: adminPage(() => import('./pages/audit-log')),
      handle: { meta: routeMeta(adminSections.auditLog) },
      path: adminSections.auditLog.segment,
    },
  ],
  element: adminPage(() => import('./pages/_layout')),
  errorElement: <AdminRouteError />,
  handle: {
    meta: routeMeta({
      icon: ShieldCheckIcon,
      Skeleton: createSurfaceSkeleton('list'),
      titleKey: 'admin.title',
    }),
  },
  path: '/',
};

export const adminRoutes: RouteObject[] = [
  adminRoute,
  { element: <Navigate replace to="/" />, path: '*' },
];
