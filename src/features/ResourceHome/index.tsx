'use client';

import { memo, useLayoutEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router';

import { ResourceManager } from '@/features/ResourceManager';
import { useInitFileCheck } from '@/features/ResourceManager/hooks/useInitFileCheck';
import { useResourceManagerStore } from '@/features/ResourceManager/store';
import { WorkGallery } from '@/features/WorkGallery';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { FilesTabs } from '@/types/files';

import { ResourceHomeDashboard as HomeDashboard } from './Home';
import { resolveResourceRoute } from './paths';

const ResourceHomePage = memo(() => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useWorkspaceAwareNavigate();
  const [setCategory, setLibraryId] = useResourceManagerStore((s) => [
    s.setCategory,
    s.setLibraryId,
  ]);

  const view = resolveResourceRoute(location.pathname, searchParams);
  const redirectTo = view.kind === 'redirect' ? view.to : null;
  // Legacy item URLs still open over the original dashboard.
  const categoryParam = view.kind === 'drive' ? view.category : FilesTabs.Home;

  useLayoutEffect(() => {
    if (redirectTo) navigate(redirectTo, { replace: true });
  }, [redirectTo, navigate]);

  useLayoutEffect(() => {
    setLibraryId(undefined);
    setCategory(categoryParam);
  }, [categoryParam, setCategory, setLibraryId]);

  // Sync the open item from the URL: `/resource/{file,page}/:id` paths, or
  // the drive explorer's own `?file=` preview.
  useInitFileCheck(view.kind === 'file' || view.kind === 'page' ? view.id : null);

  if (redirectTo) return null;
  if (view.kind === 'works') return <WorkGallery galleryKey={view.galleryKey} />;

  return <ResourceManager content={view.kind === 'drive' ? undefined : <HomeDashboard />} />;
});

ResourceHomePage.displayName = 'ResourceHomePage';

export { ResourceHomePage };
