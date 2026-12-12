'use client';

import { Flexbox, Grid, Tag, Text } from '@lobehub/ui';
import isEqual from 'fast-deep-equal';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { aiProviderSelectors, useAiInfraStore } from '@/store/aiInfra';

import { ProviderCard as Card } from './Card';
import { SortableProviderGrid } from './SortableProviderGrid';

const loadingArr = Array.from({ length: 12 })
  .fill('-')
  .map((item, index) => `${index}x${item}`);

type ListProps = {
  onProviderSelect: (provider: string) => void;
  showPriority?: boolean;
};

const List = memo((props: ListProps) => {
  const { onProviderSelect, showPriority } = props;
  const { t } = useTranslation('modelProvider');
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

  const skeleton = (
    <Flexbox gap={24} paddingBlock={'0 16px'}>
      <Flexbox horizontal align={'center'} gap={4}>
        <Text strong style={{ fontSize: 16 }}>
          {t('list.title.enabled')}
        </Text>
      </Flexbox>
      <Grid gap={16} rows={columns}>
        {loadingArr.map((item) => (
          <Card
            loading
            enabled={false}
            id={item}
            key={item}
            source={'builtin'}
            onProviderSelect={onProviderSelect}
          />
        ))}
      </Grid>
    </Flexbox>
  );

  return (
    <AsyncBoundary
      data={initAiProviderList ? true : undefined}
      error={error}
      errorVariant={'page'}
      isLoading={!initAiProviderList && !error}
      loading={skeleton}
      onRetry={() => revalidate()}
    >
      <Flexbox gap={24}>
        <Flexbox horizontal align={'center'} gap={8}>
          <Text strong style={{ fontSize: 18 }}>
            {t('list.title.enabled')}
          </Text>
          <Tag>{enabledList.length}</Tag>
        </Flexbox>
        {showPriority ? (
          <SortableProviderGrid
            columns={columns}
            providers={enabledList}
            onProviderSelect={onProviderSelect}
          />
        ) : (
          <Grid gap={16} rows={columns}>
            {enabledList.map((item) => (
              <Card {...item} key={item.id} onProviderSelect={onProviderSelect} />
            ))}
          </Grid>
        )}
      </Flexbox>
      {disabledCustomList.length > 0 && (
        <Flexbox gap={24}>
          <Flexbox horizontal align={'center'} gap={8}>
            <Text strong style={{ fontSize: 18 }}>
              {t('list.title.custom')}
            </Text>
            <Tag>{disabledCustomList.length}</Tag>
          </Flexbox>
          <Grid gap={16} rows={columns}>
            {disabledCustomList.map((item) => (
              <Card {...item} key={item.id} onProviderSelect={onProviderSelect} />
            ))}
          </Grid>
        </Flexbox>
      )}
      <Flexbox gap={24}>
        <Flexbox horizontal align={'center'} gap={8}>
          <Text strong style={{ fontSize: 18 }}>
            {t('list.title.disabled')}
          </Text>
          <Tag>{disabledList.length}</Tag>
        </Flexbox>
        <Grid gap={16} rows={columns}>
          {disabledList.map((item) => (
            <Card {...item} key={item.id} onProviderSelect={onProviderSelect} />
          ))}
        </Grid>
      </Flexbox>
    </AsyncBoundary>
  );
});

export { List };
