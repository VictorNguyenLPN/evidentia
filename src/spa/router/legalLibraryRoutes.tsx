import { FilesIcon, FoldersIcon } from 'lucide-react';
import { type RouteObject, useParams } from 'react-router';

import { RouteSegmentSkeleton } from '@/components/Skeleton/RouteSegment';
import { createSurfaceSkeleton } from '@/components/Skeleton/Surface';
import { PRIVATE_RESOURCE_PATH, SHARED_LEGAL_PATH } from '@/features/ResourceLibraries/paths';
import { PrivateLibrarySkeleton } from '@/features/ResourceLibraries/PrivateLibrarySkeleton';
import { SharedLegalSkeleton } from '@/features/SharedLegal/CatalogueSkeleton';
import { LegacyPathRedirect } from '@/spa/router/LegacyPathRedirect';
import { routeMeta } from '@/spa/router/routeMeta';
import { dynamicElement, ErrorBoundary } from '@/utils/router';

const LegacyPublicDocuments = () => {
  const { lawId } = useParams();
  const path = lawId ? `${SHARED_LEGAL_PATH}/${encodeURIComponent(lawId)}` : SHARED_LEGAL_PATH;
  return <LegacyPathRedirect to={path} />;
};

export const legalLibraryRoutes: RouteObject[] = [
  {
    element: dynamicElement(() => import('@/routes/(main)/public-documents'), 'Public documents', {
      fallback: <RouteSegmentSkeleton />,
      preloadId: 'resource',
    }),
    errorElement: <ErrorBoundary />,
    handle: {
      meta: routeMeta({
        icon: FilesIcon,
        Skeleton: SharedLegalSkeleton,
        titleKey: 'navigation.sharedLegal',
      }),
    },
    path: 'public-documents/:lawId?',
  },
  ...['laws', 'public'].map((segment) => ({
    element: <LegacyPublicDocuments />,
    handle: { legacyRedirect: true },
    path: `${segment}/:lawId?`,
  })),
  {
    element: dynamicElement(() => import('@/routes/(main)/spaces'), 'Spaces', {
      fallback: <RouteSegmentSkeleton />,
      preloadId: 'resource',
    }),
    errorElement: <ErrorBoundary />,
    handle: {
      meta: routeMeta({
        icon: FoldersIcon,
        Skeleton: PrivateLibrarySkeleton,
        titleKey: 'navigation.privateLibrary',
      }),
    },
    path: 'spaces',
  },
  {
    element: dynamicElement(
      () => import('@/routes/(main)/page/[id]/permission'),
      'Spaces > Page permissions',
      { fallback: <RouteSegmentSkeleton /> },
    ),
    path: 'spaces/pages/:id/permission',
    handle: {
      meta: routeMeta({
        titleKey: 'navigation.resourcePages',
        Skeleton: createSurfaceSkeleton('form'),
      }),
    },
  },
  ...['spaces/pages/:id', 'spaces/files/:id'].map((path) => ({
    element: dynamicElement(() => import('@/routes/(main)/spaces/item'), 'Spaces > Document', {
      fallback: <RouteSegmentSkeleton />,
    }),
    handle: {
      meta: routeMeta({
        titleKey: 'navigation.privateLibrary',
        Skeleton: createSurfaceSkeleton('detail'),
      }),
    },
    path,
  })),
  {
    element: <LegacyPathRedirect escape to={PRIVATE_RESOURCE_PATH} />,
    handle: { legacyRedirect: true },
    path: 'private',
  },
];
