'use client';

import { memo } from 'react';
import { Outlet, useLocation, useParams } from 'react-router';

import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';

import { Layout } from './_layout/Desktop';
import { ProviderDetailPage as ProviderDetailPageComponent } from './detail';

// Layout component that wraps provider pages with navigation
export const ProviderLayout = memo(() => {
  const navigate = useWorkspaceAwareNavigate();
  const { pathname } = useLocation();
  return (
    <Layout
      mobileList={/\/provider\/all\/?$/.test(pathname)}
      onProviderSelect={(key) => navigate(`/settings/provider/${key}`)}
    >
      <Outlet />
    </Layout>
  );
});

ProviderLayout.displayName = 'ProviderLayout';

// Detail page component that receives providerId from route params
export const ProviderDetailPage = memo(() => {
  const params = useParams<{ providerId: string }>();
  const navigate = useWorkspaceAwareNavigate();

  const handleProviderSelect = (providerKey: string) => {
    navigate(`/settings/provider/${providerKey}`);
  };

  return (
    <ProviderDetailPageComponent
      id={params.providerId ?? ''}
      onProviderSelect={handleProviderSelect}
    />
  );
});

ProviderDetailPage.displayName = 'ProviderDetailPage';

export { Page } from './(list)';
