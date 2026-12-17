'use client';

import isEqual from 'fast-deep-equal';
import { memo } from 'react';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { aiProviderSelectors, useAiInfraStore } from '@/store/aiInfra';

import { ProviderCard as Card } from './Card';
import { ProviderGridContent, ProviderGridSkeleton } from './Content';
import { SortableProviderGrid } from './SortableProviderGrid';

type ListProps = {
  onProviderSelect: (provider: string) => void;
  showPriority?: boolean;
};

const List = memo((props: ListProps) => {
  const { onProviderSelect, showPriority } = props;
  const columns = useIsMobileWeb() ? 1 : 3;
  const enabledList = useAiInfraStore(aiProviderSelectors.enabledAiProviderList, isEqual);
  const disabledList = useAiInfraStore(aiProviderSelectors.disabledAiProviderList, isEqual);
  const disabledCustomList = useAiInfraStore(
    aiProviderSelectors.disabledCustomAiProviderList,
    isEqual,
  );
  const [initAiProviderList] = useAiInfraStore((s) => [s.initAiProviderList]);
  // Own the same list fetch (SWR-deduped with ProviderMenu) so a failed load
  // shows error + Retry here too, instead of a permanent skeleton grid
  // (`initAiProviderList` only flips on success).
  const useFetchAiProviderList = useAiInfraStore((s) => s.useFetchAiProviderList);
  const { error, revalidate } = useFetchAiProviderList();

  return (
    <AsyncBoundary
      data={initAiProviderList ? true : undefined}
      error={error}
      errorVariant={'page'}
      isLoading={!initAiProviderList && !error}
      loading={<ProviderGridSkeleton />}
      onRetry={() => revalidate()}
    >
      <ProviderGridContent
        custom={disabledCustomList.map((item) => (
          <Card {...item} key={item.id} onProviderSelect={onProviderSelect} />
        ))}
        disabled={disabledList.map((item) => (
          <Card {...item} key={item.id} onProviderSelect={onProviderSelect} />
        ))}
        enabled={enabledList.map((item) => (
          <Card {...item} key={item.id} onProviderSelect={onProviderSelect} />
        ))}
        orderedGrid={
          showPriority ? (
            <SortableProviderGrid
              columns={columns}
              providers={enabledList}
              onProviderSelect={onProviderSelect}
            />
          ) : undefined
        }
      />
    </AsyncBoundary>
  );
});

export { List };
