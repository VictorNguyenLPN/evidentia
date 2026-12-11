'use client';

import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';

import { Layout as DesktopLayout } from '../_layout/Desktop';
import { Layout as MobileLayout } from '../_layout/Mobile';
import { ProviderDetailPage } from '../detail';

const Page = (props: { mobile?: boolean }) => {
  const [SearchParams, setSearchParams] = useSearchParams();
  const [provider, setProviderState] = useState(SearchParams.get('provider') || 'all');
  const setProvider = useCallback(
    (provider: string) => {
      setSearchParams({ active: 'provider', provider });
      setProviderState(provider);
    },
    [setSearchParams],
  );

  const { mobile } = props;
  const ProviderLayout = mobile ? MobileLayout : DesktopLayout;

  const ProviderListPage = useMemo(() => {
    return <ProviderDetailPage id={provider} onProviderSelect={setProvider} />;
  }, [provider, setProvider]);

  return (
    <ProviderLayout mobileList={provider === 'all'} onProviderSelect={setProvider}>
      {ProviderListPage}
    </ProviderLayout>
  );
};

export { Page };
