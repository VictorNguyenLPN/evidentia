'use client';

import { Flexbox } from '@lobehub/ui';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { SkeletonList } from '@/features/NavPanel/components/SkeletonList';
import { useAiInfraStore } from '@/store/aiInfra/store';

import { AddNewProvider } from './AddNew';
import { All } from './All';
import { ProviderMenuFrame } from './Frame';
import { ProviderList } from './List';
import { SearchResult } from './SearchResult';

const ProviderMenu = ({
  mobile,
  showAll = !mobile,
  onProviderSelect = () => {},
}: {
  mobile?: boolean;
  onProviderSelect?: (providerKey: string) => void;
  showAll?: boolean;
}) => {
  const [initAiProviderList, providerSearchKeyword, useFetchAiProviderList] = useAiInfraStore(
    (s) => [s.initAiProviderList, s.providerSearchKeyword, s.useFetchAiProviderList],
  );

  // Own the provider-list fetch here so a failed load surfaces error + Retry
  // instead of a permanent skeleton — `initAiProviderList` only flips on success
  //
  const { error, revalidate } = useFetchAiProviderList();

  return (
    <ProviderMenuFrame
      keyword={providerSearchKeyword}
      mobile={mobile}
      onSearch={(providerSearchKeyword) => useAiInfraStore.setState({ providerSearchKeyword })}
    >
      <Flexbox gap={4} padding={'0 4px 4px'}>
        {showAll && <All onClick={onProviderSelect} />}
        <AddNewProvider />
      </Flexbox>
      <Flexbox gap={4} paddingInline={4} style={{ paddingBottom: 32 }}>
        <AsyncBoundary
          data={initAiProviderList ? true : undefined}
          error={error}
          errorVariant={'page'}
          isLoading={!initAiProviderList && !error}
          loading={<SkeletonList />}
          onRetry={() => revalidate()}
        >
          {providerSearchKeyword.trim() ? (
            <SearchResult onProviderSelect={onProviderSelect} />
          ) : (
            <ProviderList onProviderSelect={onProviderSelect} />
          )}
        </AsyncBoundary>
      </Flexbox>
    </ProviderMenuFrame>
  );
};

export { ProviderMenu };
