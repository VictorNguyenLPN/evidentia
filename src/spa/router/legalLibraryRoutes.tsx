import { LockIcon, ScaleIcon } from 'lucide-react';
import type { RouteObject } from 'react-router';

import { RouteSegmentSkeleton } from '@/components/Skeleton/RouteSegment';
import { PrivateLibrarySkeleton } from '@/features/ResourceLibraries/PrivateLibrarySkeleton';
import { SharedLegalSkeleton } from '@/features/SharedLegal/CatalogueSkeleton';
import { routeMeta } from '@/spa/router/routeMeta';
import { dynamicElement, ErrorBoundary } from '@/utils/router';

export const legalLibraryRoutes: RouteObject[] = [
  {
    element: dynamicElement(() => import('@/routes/(main)/public'), 'Laws', {
      fallback: <RouteSegmentSkeleton />,
      preloadId: 'resource',
    }),
    errorElement: <ErrorBoundary />,
    handle: {
      meta: routeMeta({
        icon: ScaleIcon,
        Skeleton: SharedLegalSkeleton,
        titleKey: 'navigation.sharedLegal',
      }),
    },
    path: 'public/:lawId?',
  },
  {
    element: dynamicElement(() => import('@/routes/(main)/private'), 'My Documents', {
      fallback: <RouteSegmentSkeleton />,
      preloadId: 'resource',
    }),
    errorElement: <ErrorBoundary />,
    handle: {
      meta: routeMeta({
        icon: LockIcon,
        Skeleton: PrivateLibrarySkeleton,
        titleKey: 'navigation.privateLibrary',
      }),
    },
    path: 'private',
  },
];
