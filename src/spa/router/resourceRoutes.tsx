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
import { createSurfaceSkeleton } from '@/components/Skeleton/Surface';
import { RESOURCE_HOME_PATH } from '@/features/ResourceHome/paths';
import { ResourceCategorySkeleton } from '@/features/ResourceHome/Skeleton';
import {
  createDocsItemRouteMeta,
  createLibraryRouteMeta,
} from '@/features/ResourceManager/routeMeta';
import { LegacyPathRedirect } from '@/spa/router/LegacyPathRedirect';
import { libraryTreeLoader } from '@/spa/router/libraryTreeLoader';
import { routeMeta } from '@/spa/router/routeMeta';
import { worksLoader } from '@/spa/router/worksLoader';
import { dynamicElement, ErrorBoundary } from '@/utils/router';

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
    { preloadId: 'resource' },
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
            { preloadId: 'resource' },
          ),
          handle: {
            meta: routeMeta({
              icon: LayoutDashboardIcon,
              Skeleton: ResourceHomeSkeleton,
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
            { preloadId: 'resource' },
          ),
          handle: {
            meta: routeMeta({
              icon: LockIcon,
              titleKey: 'navigation.privateLibrary',
            }),
          },
          path: 'private',
        },
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/private/manage'),
            'Resource > Private > Manage',
            { preloadId: 'resource' },
          ),
          path: 'private/manage',
        },
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/laws'),
            'Desktop > Resource > Shared Laws',
            { preloadId: 'resource' },
          ),
          handle: {
            meta: routeMeta({
              icon: ScaleIcon,
              titleKey: 'navigation.sharedLegal',
            }),
          },
          path: 'public/:lawId?',
        },
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/laws/legacy'),
            'Resource > Legacy Shared Laws',
          ),
          path: 'laws/:lawId?',
        },
        // The cloud sandbox's drives, beside the file drive (moved out of settings).
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/(home)/sandbox-storage'),
            'Desktop > Resource > Sandbox Storage',
            { preloadId: 'resource' },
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
            { preloadId: 'resource' },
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
            { preloadId: 'resource' },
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
            { preloadId: 'resource' },
          ),
          handle: {
            meta: routeMeta({
              icon: FilePenIcon,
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
            { preloadId: 'resource' },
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
            { preloadId: 'resource' },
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
        { preloadId: 'resource' },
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
          ),
          handle: { meta: createLibraryRouteMeta({ icon: LibraryBigIcon }) },
          index: true,
        },
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/library/permission'),
            'Desktop > Resource > Library > Permission',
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
          ),
          handle: { meta: createLibraryRouteMeta({ icon }) },
          path,
        })),
        // Legacy folder links (`/resource/library/<id>/<folderSlug>`) redirect to `folder/<id>`.
        {
          element: dynamicElement(
            () => import('@/routes/(main)/resource/library/[slug]'),
            'Desktop > Resource > Library > Slug',
          ),
          handle: { meta: createLibraryRouteMeta({ icon: LibraryBigIcon }) },
          path: ':slug',
        },
      ],
      element: dynamicElement(
        () => import('@/routes/(main)/resource/library/_layout'),
        'Desktop > Resource > Library > Layout',
      ),
      loader: libraryTreeLoader,
      path: 'library/:id',
    },
  ],
  element: dynamicElement(
    () => import('@/routes/(main)/resource/_layout'),
    'Desktop > Resource > Layout',
    { preloadId: 'resource' },
  ),
  errorElement: <ErrorBoundary />,
  handle: { meta: routeMeta({ Skeleton: createSurfaceSkeleton('list') }) },
  path: 'resource',
};
