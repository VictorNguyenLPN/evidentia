'use client';

import { Flexbox } from '@lobehub/ui';
import { memo } from 'react';
import { useParams } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { RouteLoading } from '@/components/Skeleton/RouteSegment';
import { DetailProvider } from '@/features/Community/Detail/Provider/DetailProvider';
import { Details } from '@/features/Community/Detail/Provider/Details';
import { Header } from '@/features/Community/Detail/Provider/Header';
import { useDiscoverStore } from '@/store/discover';
import { providerSelectors } from '@/store/discover/selectors';

import NotFound from '../components/NotFound';

interface ProviderDetailPageProps {
  mobile?: boolean;
}

const ProviderDetailPage = memo<ProviderDetailPageProps>(({ mobile }) => {
  const params = useParams<{ slug: string }>();
  const identifier = decodeURIComponent(params.slug ?? '');

  const useProviderDetail = useDiscoverStore((s) => s.useFetchProviderDetail);
  const { error, isLoading, mutate, queryKey } = useProviderDetail({
    identifier,
    withReadme: true,
  });
  const data = useDiscoverStore(providerSelectors.providerDetail(queryKey));
  if (data === undefined) {
    if (isLoading) return <RouteLoading />;
    if (error) return <AsyncError error={error} variant={'page'} onRetry={() => void mutate()} />;
    return <NotFound />;
  }

  return (
    <DetailProvider config={data}>
      <Flexbox gap={16}>
        <Header mobile={mobile} />
        <Details mobile={mobile} />
      </Flexbox>
    </DetailProvider>
  );
});

export const MobileProviderPage = (_props: { mobile?: boolean }) => {
  return <ProviderDetailPage mobile={true} />;
};

export default ProviderDetailPage;
