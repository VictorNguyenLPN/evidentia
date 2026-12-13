import { type HeatmapsProps } from '@lobehub/charts';
import { cssVar, Flexbox, Icon, Tabs, Tag } from '@lobehub/ui';
import { CoinsIcon, FlameIcon, MessageSquareIcon } from 'lucide-react';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { statsActions, statsSelectors, useStatsStore } from '@/store/stats';

import { HeatmapType } from '../../types';
import { StatsFormGroup } from '../components/StatsFormGroup';
import { ActivityHeatmap } from './ActivityHeatmap';
import { HeatmapStats } from './HeatmapStats';

const AiHeatmaps = memo<
  Omit<HeatmapsProps, 'data' | 'ref'> & { inShare?: boolean; mobile?: boolean }
>(({ inShare, mobile, ...rest }) => {
  const { t } = useTranslation('auth');
  const [type, setType] = useState<HeatmapType>(
    inShare ? HeatmapType.Messages : HeatmapType.Tokens,
  );
  const isTokens = type === HeatmapType.Tokens;

  const { error, revalidate } = statsActions.useFetchHeatmap(type);
  // A restored empty year stays unsettled until the server confirms it, so a
  // failed refresh surfaces the error instead of an endless loading state.
  const data = useStatsStore(statsSelectors.settledHeatmap(type));
  const loading = !data;

  const days = data?.filter((item) => item.level > 0).length || '--';
  const hotDays = data?.filter((item) => item.level >= 3).length || '--';

  const content = (
    <AsyncBoundary data={data} error={error} errorVariant={'block'} onRetry={() => revalidate()}>
      <ActivityHeatmap
        blockMargin={mobile ? 3 : undefined}
        blockRadius={mobile ? 2 : undefined}
        blockSize={mobile ? 6 : 14}
        data={data || []}
        loading={loading}
        tokens={isTokens}
        style={{
          alignSelf: 'center',
        }}
        {...rest}
      />
    </AsyncBoundary>
  );

  const typeSwitch = (
    <Tabs
      activeKey={type}
      size={'small'}
      style={{ width: 'auto' }}
      items={[
        {
          icon: <Icon icon={CoinsIcon} />,
          key: HeatmapType.Tokens,
          label: t('stats.tokens'),
        },
        {
          icon: <Icon icon={MessageSquareIcon} />,
          key: HeatmapType.Messages,
          label: t('stats.messages'),
        },
      ]}
      onChange={(key) => setType(key as HeatmapType)}
    />
  );

  const dayTags = (
    <Flexbox horizontal gap={8}>
      <Tag variant={'filled'}>{[days, t('stats.days')].join(' ')}</Tag>
      <Tag color={'success'} icon={<Icon icon={FlameIcon} />} variant={'filled'}>
        {[hotDays, t('stats.days')].join(' ')}
      </Tag>
    </Flexbox>
  );

  if (inShare) {
    return (
      <Flexbox gap={4}>
        <Flexbox horizontal align={'baseline'} gap={4} justify={'space-between'}>
          <div
            style={{
              color: cssVar.colorTextDescription,
              fontSize: 12,
            }}
          >
            {t('stats.lastYearActivity')}
          </div>
          {dayTags}
        </Flexbox>
        {content}
      </Flexbox>
    );
  }

  return (
    <StatsFormGroup
      afterTitle={typeSwitch}
      extra={dayTags}
      fontSize={16}
      title={t('stats.lastYearActivity')}
    >
      <HeatmapStats />
      {content}
    </StatsFormGroup>
  );
});

export { AiHeatmaps };
