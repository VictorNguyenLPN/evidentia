'use client';

import {
  ClipboardListIcon,
  FilePenIcon,
  FilesIcon,
  FileText,
  HardDriveIcon,
  ImageIcon,
  LibraryBigIcon,
  Mic2,
  ServerIcon,
  SquarePlay,
} from 'lucide-react';
import type { RouteObject } from 'react-router';

import { BusinessResourceRoutes } from '@/business/client/BusinessDesktopRoutes';
import { ResourceHomeSkeleton } from '@/components/Skeleton/ResourceHome';
import { RouteSegmentSkeleton } from '@/components/Skeleton/RouteSegment';
import { createSurfaceSkeleton } from '@/components/Skeleton/Surface';
import { ResourceCategorySkeleton } from '@/features/ResourceHome/Skeleton';
import { createDocsItemRouteMeta } from '@/features/ResourceManager/routeMeta';
import { routeMeta } from '@/spa/router/routeMeta';
import { worksLoader } from '@/spa/router/worksLoader';
import { dynamicElement, ErrorBoundary, redirectElement } from '@/utils/router';

const resourceFallback = <RouteSegmentSkeleton />;
const resourcePageOptions = { fallback: resourceFallback, preloadId: 'resource' };

// Drive views share the Docs home page: /resource/drive, /resource/drive/images, …
const resourceDriveRoutes: RouteObject[] = [
  { icon: HardDriveIcon, path: 'drive', titleKey: 'navigation.resourceDrive' },
  { icon: FileText, path: 'drive/documents', titleKey: 'navigation.resourceDocuments' },
  { icon: ImageIcon, path: 'drive/images', titleKey: 'navigation.resourceImages' },
  { icon: SquarePlay, path: 'drive/videos', titleKey: 'navigation.resourceVideos' },
  { icon: Mic2, path: 'drive/audios', titleKey: 'navigation.resourceAudios' },
  { icon: FilesIcon, path: 'drive/files', titleKey: 'navigation.resourceFiles' },
  { icon: HardDriveIcon, path: 'drive/:category', titleKey: 'navigation.resourceDrive' },
].map(({ icon, path, titleKey }) => ({
  element: dynamicElement(
    () => import('@/routes/(main)/resource/(home)'),
    `Desktop > Resource > Home > ${path}`,
    resourcePageOptions,
  ),
  handle: { meta: routeMeta({ icon, titleKey }) },
  path,
}));

/**
 * Docs dashboard, Drive and Works share a layout across the root and workspace routes.
 */
export const resourceRoute: RouteObject = {
  children: [
    // Home routes (resource list)
    {
      children: [
        { element: redirectElement('/'), index: true },
        ...BusinessResourceRoutes,
        ...resourceDriveRoutes,
        ...['overview', 'public/*', 'private/*', 'laws/*'].map((path) => ({
          element: redirectElement('/'),
          path,
        })),
        // The cloud sandbox's drives, beside the file drive (moved out of settings).
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/sandbox-storage'),
            'Desktop > Resource > Sandbox Storage',
            resourcePageOptions,
          ),
          handle: {
            meta: routeMeta({
              icon: ServerIcon,
              Skeleton: createSurfaceSkeleton('list'),
              titleKey: 'navigation.resourceSandboxStorage',
            }),
          },
          path: 'sandbox-storage',
        },
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)'),
            'Desktop > Resource > Home > Works',
            resourcePageOptions,
          ),
          handle: {
            meta: routeMeta({ icon: ClipboardListIcon, titleKey: 'navigation.resourceWorks' }),
          },
          loader: worksLoader,
          path: 'works',
        },
        // Legacy bookmarks for the Pages workspace still open its dashboard.
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)'),
            'Desktop > Resource > Home > Pages',
            resourcePageOptions,
          ),
          handle: {
            meta: routeMeta({
              icon: FilePenIcon,
              Skeleton: ResourceHomeSkeleton,
              titleKey: 'navigation.resourcePages',
            }),
          },
          path: 'page',
        },
        // A page or file opened inside Docs, over the home dashboard.
        ...(
          [
            { icon: FilePenIcon, path: 'page/:id', titleKey: 'navigation.resourcePages' },
            { icon: FilesIcon, path: 'file/:id', titleKey: 'navigation.resourceFiles' },
          ] as const
        ).map(({ icon, path, titleKey }) => ({
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)'),
            `Desktop > Resource > Home > ${path}`,
            resourcePageOptions,
          ),
          handle: { meta: createDocsItemRouteMeta(icon, titleKey) },
          path,
        })),
        // Legacy category paths (/resource/documents, /resource/all, …)
        // redirect into the drive.
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)'),
            'Desktop > Resource > Home > Category',
            resourcePageOptions,
          ),
          handle: {
            meta: routeMeta({ icon: LibraryBigIcon, titleKey: 'navigation.resources' }),
          },
          loader: worksLoader,
          path: ':category',
        },
      ],
      element: dynamicElement(
        () => import('@/routes/(main)/resource/(home)/_layout'),
        'Desktop > Resource > Home > Layout',
        resourcePageOptions,
      ),
      handle: { meta: routeMeta({ Skeleton: ResourceCategorySkeleton }) },
    },
  ],
  element: dynamicElement(
    () => import('@/routes/(main)/resource/_layout'),
    'Desktop > Resource > Layout',
    resourcePageOptions,
  ),
  errorElement: <ErrorBoundary />,
  handle: { meta: routeMeta({ Skeleton: createSurfaceSkeleton('list') }) },
  path: 'resource',
};
