'use client';

import {
  ClipboardListIcon,
  FilePenIcon,
  FilesIcon,
  FileText,
  FolderIcon,
  HardDriveIcon,
  ImageIcon,
  LayoutDashboardIcon,
  LibraryBigIcon,
  LockIcon,
  Mic2,
  ScaleIcon,
  ServerIcon,
  SquarePlay,
} from 'lucide-react';
import type { RouteObject } from 'react-router';

import { BusinessResourceRoutes } from '@/business/client/BusinessDesktopRoutes';
import { ResourceHomeSkeleton } from '@/components/Skeleton/ResourceHome';
import { RouteSegmentSkeleton } from '@/components/Skeleton/RouteSegment';
import { createSurfaceSkeleton } from '@/components/Skeleton/Surface';
import { RESOURCE_HOME_PATH } from '@/features/ResourceHome/paths';
import { ResourceCategorySkeleton } from '@/features/ResourceHome/Skeleton';
import { ResourceOverviewSkeleton } from '@/features/ResourceLibraries/OverviewLayout';
import { PrivateLibrarySkeleton } from '@/features/ResourceLibraries/PrivateLibrarySkeleton';
import {
  createDocsItemRouteMeta,
  createLibraryRouteMeta,
} from '@/features/ResourceManager/routeMeta';
import { SharedLegalSkeleton } from '@/features/SharedLegal/CatalogueSkeleton';
import { LegacyPathRedirect } from '@/spa/router/LegacyPathRedirect';
import { libraryTreeLoader } from '@/spa/router/libraryTreeLoader';
import { routeMeta } from '@/spa/router/routeMeta';
import { worksLoader } from '@/spa/router/worksLoader';
import { dynamicElement, ErrorBoundary } from '@/utils/router';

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
 * Docs (`/resource`): the home dashboard, the drive, the library gallery and
 * Works share one layout and sidebar; a library opens under `library/:id` with
 * its own sidebar. Shared by the root and the workspace route trees.
 */
export const resourceRoute: RouteObject = {
  children: [
    // Home routes (resource list)
    {
      children: [
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/overview'),
            'Resource > Overview',
            resourcePageOptions,
          ),
          handle: {
            meta: routeMeta({
              icon: LayoutDashboardIcon,
              Skeleton: ResourceOverviewSkeleton,
              titleKey: 'navigation.resources',
            }),
          },
          index: true,
        },
        ...BusinessResourceRoutes,
        ...resourceDriveRoutes,
        {
          element: <LegacyPathRedirect to={RESOURCE_HOME_PATH} />,
          path: 'overview',
        },
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/private'),
            'Resource > Private',
            resourcePageOptions,
          ),
          handle: {
            meta: routeMeta({
              icon: LockIcon,
              Skeleton: PrivateLibrarySkeleton,
              titleKey: 'navigation.privateLibrary',
            }),
          },
          path: 'private',
        },
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/private/manage'),
            'Resource > Private > Manage',
            resourcePageOptions,
          ),
          handle: { meta: routeMeta({ Skeleton: PrivateLibrarySkeleton }) },
          path: 'private/manage',
        },
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/laws'),
            'Desktop > Resource > Shared Laws',
            resourcePageOptions,
          ),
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
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/laws/legacy'),
            'Resource > Legacy Shared Laws',
            { fallback: resourceFallback },
          ),
          handle: { meta: routeMeta({ Skeleton: SharedLegalSkeleton }) },
          path: 'laws/:lawId?',
        },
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
        // Library gallery: every library as a cover card; a library itself
        // opens under `library/:id` with its own sidebar.
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/library'),
            'Desktop > Resource > Library Gallery',
            resourcePageOptions,
          ),
          handle: {
            meta: routeMeta({ icon: LibraryBigIcon, titleKey: 'navigation.knowledgeBase' }),
          },
          path: 'library',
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
    // Library routes (knowledge base detail)
    {
      children: [
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/library'),
            'Desktop > Resource > Library',
            { fallback: resourceFallback },
          ),
          handle: { meta: createLibraryRouteMeta({ icon: LibraryBigIcon }) },
          index: true,
        },
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/library/permission'),
            'Desktop > Resource > Library > Permission',
            { fallback: resourceFallback },
          ),
          handle: {
            meta: createLibraryRouteMeta({
              icon: LibraryBigIcon,
              Skeleton: createSurfaceSkeleton('form'),
            }),
          },
          path: 'permission',
        },
        // A folder (`folder/<docs_id>`), page (`docs/<docs_id>`) or file
        // (`file/<file_id>`) opened inside the library, all addressed by id.
        ...(
          [
            { icon: FolderIcon, path: 'folder/:folderId' },
            { icon: FilePenIcon, path: 'docs/:itemId' },
            { icon: FilesIcon, path: 'file/:itemId' },
          ] as const
        ).map(({ icon, path }) => ({
          element: dynamicElement(
            () => import('@/routes/(main)/resource/library'),
            `Desktop > Resource > Library > ${path}`,
            { fallback: resourceFallback },
          ),
          handle: { meta: createLibraryRouteMeta({ icon }) },
          path,
        })),
        // Legacy folder links (`/resource/library/<id>/<folderSlug>`) redirect to `folder/<id>`.
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/library/[slug]'),
            'Desktop > Resource > Library > Slug',
            { fallback: resourceFallback },
          ),
          handle: { meta: createLibraryRouteMeta({ icon: LibraryBigIcon }) },
          path: ':slug',
        },
      ],
      element: dynamicElement(
        () => import('@/routes/(main)/resource/library/_layout'),
        'Desktop > Resource > Library > Layout',
        { fallback: resourceFallback },
      ),
      loader: libraryTreeLoader,
      path: 'library/:id',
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
