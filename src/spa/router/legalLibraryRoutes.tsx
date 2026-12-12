import { LockIcon, ScaleIcon } from 'lucide-react';
import { type RouteObject, useParams } from 'react-router';

import { RouteSegmentSkeleton } from '@/components/Skeleton/RouteSegment';
import { SHARED_LEGAL_PATH } from '@/features/ResourceHome/paths';
import { PrivateLibrarySkeleton } from '@/features/ResourceLibraries/PrivateLibrarySkeleton';
import { SharedLegalSkeleton } from '@/features/SharedLegal/CatalogueSkeleton';
import { LegacyPathRedirect } from '@/spa/router/LegacyPathRedirect';
import { routeMeta } from '@/spa/router/routeMeta';
import { dynamicElement, ErrorBoundary } from '@/utils/router';

const LegacyPublicLaws = () => {
  const { lawId } = useParams();
  const path = lawId ? `${SHARED_LEGAL_PATH}/${encodeURIComponent(lawId)}` : SHARED_LEGAL_PATH;
  return <LegacyPathRedirect to={path} />;
};

export const legalLibraryRoutes: RouteObject[] = [
  {
    element: dynamicElement(() => import('@/routes/(main)/laws'), 'Laws', {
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
    path: 'laws/:lawId?',
  },
  {
    element: <LegacyPublicLaws />,
    handle: { legacyRedirect: true },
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
